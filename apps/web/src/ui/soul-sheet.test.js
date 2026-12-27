import { afterEach, expect, it, vi } from 'vitest';
import { soulTabs } from './soul-sheet.js';

function element(tag) {
  return {
    tag, children: [],
    append(...items) { this.children.push(...items); },
    addEventListener(event, handler) { this[event] = handler; },
  };
}

afterEach(() => vi.unstubAllGlobals());

it('présente le devis et transmet uniquement l’opération, la version et le reçu', async () => {
  vi.stubGlobal('document', { createElement: element });
  const submit = vi.fn();
  const offer = {
    id: 'test', title: 'Test', patron: 'Test', status: 'available', degree: 0, talents: [],
    operation: 'conclude', proposed: { used: 20, capacity: 40, resonanceResource: { maximum: 10 } },
    costs: { gold: '0', items: [], materials: [], coherence: 3 },
  };
  const soul = { origin: 'shadows.umbral-trace', resonance: [], pacts: [] };
  const dungeon = { hero: { soul }, version: 3, view: 'hero' };
  expect(soulTabs(dungeon, submit).some(tab => tab[2] === 'pacts')).toBe(false);
  soul.pacts.push(offer);
  const controls = () => soulTabs(dungeon, submit).find(tab => tab[2] === 'pacts')[1].children[1].children;
  expect(controls().some(node => node.textContent === '3 COH')).toBe(true);
  await controls().find(node => node.tag === 'button').click();
  expect(submit).toHaveBeenCalledWith({ mode: 'contract', operation: 'conclude', id: 'test', version: 3, commandId: expect.any(String) });
  offer.reason = 'Capacité insuffisante.';
  expect(controls().find(node => node.tag === 'button').disabled).toBe(true);
  expect(controls().some(node => node.textContent === offer.reason)).toBe(true);
});
