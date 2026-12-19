import { afterEach, describe, expect, it } from 'vitest';
import { renderNtrPanel } from './world-pages.js';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.events = {}; this.disabled = false; this.textContent = ''; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  get classList() { return { add() {} }; }
}

function walk(root) { return [root, ...root.children.flatMap(walk)]; }

describe('NPC LUST panel', () => {
  afterEach(() => { delete globalThis.document; });

  it('renders the gauge and per-act disabled reasons, and dispatches only enabled acts', async () => {
    globalThis.document = { createElement: tag => new Element(tag) };
    const calls = [];
    const npc = {
      npcId: 'lys', name: 'Lys', role: 'PNJ', stageLabel: 'Attiree', allegiance: 'contested',
      lust: 32, attachment: 70, convoitise: 4, discretion: 90, suspicion: 0, psyche: 0,
      actions: [], acts: [
        { id: 'tease', label: 'Aguicher', family: 'foreplay', enabled: true, why: '' },
        { id: 'toy', label: 'Jouet', family: 'act', enabled: false, why: 'Deshabillage complet requis.' },
      ],
    };
    const panel = renderNtrPanel({ npcs: { ntrEnabled: true, envyGazeOwned: false, npcs: [npc] } },
      { runNpcAction: async (...args) => { calls.push(args); } });
    const elements = walk(panel);
    expect(elements.some(el => el.textContent.includes('LUST') && el.textContent.includes('32/100'))).toBe(true);
    const tease = elements.find(el => el.tag === 'button' && el.textContent === 'Aguicher');
    const toy = elements.find(el => el.tag === 'button' && el.textContent === 'Jouet');
    expect(tease.disabled).toBe(false);
    expect(toy.disabled).toBe(true);
    expect(toy.title).toBe('Deshabillage complet requis.');
    expect(elements.some(el => el.textContent === 'Deshabillage complet requis.')).toBe(true);
    await tease.events.click();
    await toy.events.click();
    expect(calls).toEqual([['npc-lust-act', { npcId: 'lys', act: 'tease' }]]);
  });
});
