import { describe, expect, it } from 'vitest';
import { makeChain, ESSENTIALS } from './fixtures/npcs.js';

const FULL = { coherence: 20, mana: 10, roll: 0 };

describe('geass', () => {
  it('refuse sans le talent envy.trunk.gaze (palier I d\'Envie)', () => {
    const chain = makeChain();
    chain.state('lys').convoitise = 100;
    expect(() => chain.geass('lys', FULL)).toThrow(/envy.trunk.gaze/);
  });

  it('refuse sans convoitise suffisante', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 99;
    expect(() => chain.geass('lys', FULL)).toThrow(/convoitise/);
  });

  it('refuse les PNJ essentiels non volables hors quête', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    for (const npc of ESSENTIALS) {
      chain.state(npc.id).convoitise = 100;
      expect(() => chain.geass(npc.id, FULL)).toThrow(/volable hors quête/);
      expect(chain.state(npc.id).geassed).toBe(false);
    }
  });

  it('vole définitivement un PNJ volable : allegiance geass, jour du vol, coûts 6 COH + 2 Mana', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    const result = chain.geass('lys', FULL);
    expect(result.geassed).toBe(true);
    expect(result.stolenAtDay).toBe(1);
    expect(result.coherenceCost).toBe(6);
    expect(result.manaCost).toBe(2);
    expect(chain.state('lys').allegiance).toBe('geass');
    expect(chain.state('lys').geassed).toBe(true);
    expect(chain.journal.at(-1)?.type).toBe('NPC_GEASSED');
  });

  it('refuse si les ressources de You sont insuffisantes', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    expect(() => chain.geass('lys', { coherence: 5, mana: 10, roll: 0 })).toThrow(/cohérence/);
    expect(() => chain.geass('lys', { coherence: 20, mana: 1, roll: 0 })).toThrow(/mana/);
    expect(chain.state('lys').geassed).toBe(false);
  });

  it('reste réversible par purification de l\u2019Église sous 3 jours, pas au-delà', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    chain.geass('lys', FULL);
    chain.setDay(4); // 3 jours après le vol
    const purified = chain.purify('lys');
    expect(purified.purified).toBe(true);
    expect(chain.state('lys').geassed).toBe(false);
    expect(chain.state('lys').stolenAtDay).toBeNull();

    const chainLate = makeChain({ settings: { envyGazeOwned: true }, day: 1 });
    chainLate.state('lys').convoitise = 100;
    chainLate.geass('lys', FULL);
    chainLate.setDay(5);
    expect(() => chainLate.purify('lys')).toThrow(/ancré/);
    expect(chainLate.state('lys').geassed).toBe(true);
  });
});
