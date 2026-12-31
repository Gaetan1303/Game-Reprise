import { afterEach, describe, expect, it } from 'vitest';
import { renderNtrPanel } from './world-pages.js';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.events = {}; this.disabled = false; this.textContent = ''; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  get classList() { return { add() {} }; }
  get childElementCount() { return this.children.length; }
}

function walk(root) { return [root, ...root.children.flatMap(walk)]; }

describe('NPC LUST panel', () => {
  afterEach(() => { delete globalThis.document; });

  it('exposes exactly three primary commands and keeps unavailable powers disabled', async () => {
    globalThis.document = { createElement: tag => new Element(tag) };
    const calls = [];
    const npc = {
      npcId: 'lys', name: 'Lys', role: 'PNJ', stageLabel: 'Attiree', allegiance: 'contested',
      lust: 32, attachment: 70, convoitise: 4, discretion: 90, suspicion: 0, psyche: 0,
      actions: [{ id: 'hypnotize', enabled: false, why: 'Cohérence insuffisante.' }], acts: [
        { id: 'tease', label: 'Aguicher', family: 'foreplay', enabled: true, why: '' },
        { id: 'toy', label: 'Jouet', family: 'act', enabled: false, why: 'Deshabillage complet requis.' },
      ],
    };
    const panel = renderNtrPanel({ npcs: { ntrEnabled: true, envyGazeOwned: false, npcs: [npc] } },
      { runNpcAction: async (...args) => { calls.push(args); }, openDialogue: async id => calls.push(['talk', id]) });
    const elements = walk(panel);
    expect(elements.some(el => el.textContent.includes('LUST') && el.textContent.includes('32/100'))).toBe(true);
    const buttons = elements.filter(el => el.tag === 'button');
    expect(buttons.map(el => el.textContent)).toEqual(['Attaquer', 'Discuter', 'Hypnotiser']);
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[2].disabled).toBe(true);
    const reason = elements.find(el => el.textContent === 'Cohérence insuffisante.');
    expect(reason.hidden).toBe(true);
    elements.find(el => el.children.includes(buttons[2])).events.click();
    expect(reason.hidden).toBe(false);
    await buttons[2].events.click();
    expect(calls).toEqual([]);
    await buttons[1].events.click();
    expect(calls).toEqual([['talk', 'lys']]);
  });
});
