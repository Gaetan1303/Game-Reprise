import { describe, expect, it } from 'vitest';
import { NTR_TUNING } from '../src/bond.js';
import { makeChain, ESSENTIALS, HOLDER_ID, MIRI } from './fixtures/npcs.js';

const FULL = { coherence: 20, mana: 10, roll: 0 };

describe('geass', () => {
  it('refuse sans le talent envy.trunk.gaze (palier I d\'Envie)', () => {
    const chain = makeChain();
    chain.state('lys').convoitise = 100;
    expect(() => chain.geass('lys', FULL)).toThrow(/envy.trunk.gaze/);
  });

  it('refuse sans convoitise suffisante', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 9;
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
    expect(result.geassAtDay).toBe(1);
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
    expect(purified.allegiance).toBe('contested'); // lys n'a pas de détenteur
    expect(chain.state('lys').geassed).toBe(false);
    expect(chain.state('lys').geassAtDay).toBeNull();

    const chainLate = makeChain({ settings: { envyGazeOwned: true }, day: 1 });
    chainLate.state('lys').convoitise = 100;
    chainLate.geass('lys', FULL);
    chainLate.setDay(5);
    expect(() => chainLate.purify('lys')).toThrow(/ancré/);
    expect(chainLate.state('lys').geassed).toBe(true);
  });
});

describe('purification : allegiance et fenêtre', () => {
  it('purifie un PNJ sans détenteur vers contested, pas vers un holder inexistant', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    chain.geass('lys', FULL);
    const purified = chain.purify('lys');
    expect(purified.allegiance).toBe('contested');
    expect(chain.state('lys').allegiance).toBe('contested');
  });

  it('purifie vers contested quand le détenteur est mort (break kill)', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.register({ ...MIRI, id: 'nara', name: 'Nara', essential: false });
    chain.state('nara').attachment = 100;
    chain.state('nara').convoitise = 100;
    chain.break('nara', { outcome: 'kill', roll: 0 });
    expect(chain.deadIds).toContain(HOLDER_ID);
    chain.geass('nara', FULL);
    const purified = chain.purify('nara');
    expect(purified.allegiance).toBe('contested');
  });

  it('la fenêtre de purification inclut J+3 (borne fermée) et ferme à J+4', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    chain.geass('lys', FULL); // vol au jour 1
    chain.setDay(4); // J+3 : dernier jour de la fenêtre
    expect(chain.purify('lys').allegiance).toBe('contested'); // lys n'a pas de détenteur

    const chainLate = makeChain({ settings: { envyGazeOwned: true }, day: 1 });
    chainLate.state('lys').convoitise = 100;
    chainLate.geass('lys', FULL);
    chainLate.setDay(5); // J+4 : fenêtre fermée
    expect(() => chainLate.purify('lys')).toThrow(/ancré/);
  });
});

describe('farm de psyché par geass / purification', () => {
  it('un cycle geass → purify → geass n\u2019encaisse le choc psychique qu\u2019une fois', () => {
    const chain = makeChain({ settings: { envyGazeOwned: true } });
    chain.state('lys').convoitise = 100;
    chain.geass('lys', FULL);
    expect(chain.state('lys').psyche).toBe(NTR_TUNING.psyche.geassHit);
    chain.purify('lys');
    chain.geass('lys', FULL);
    expect(chain.state('lys').psyche).toBe(NTR_TUNING.psyche.geassHit);
    expect(chain.state('lys').geassEverApplied).toBe(true);
  });

  it('purify sans cohérence suffisante → refus explicite', () => {
    let coherence = 20;
    const chain = makeChain({
      settings: { envyGazeOwned: true },
      spendCoherence: (amount) => {
        if (coherence < amount) throw new Error(`Il manque ${amount} COH pour la purification.`);
        coherence -= amount;
      },
    });
    chain.state('lys').convoitise = 100;
    chain.geass('lys', FULL);
    coherence = NTR_TUNING.geass.purifyCoherenceCost - 1;
    expect(() => chain.purify('lys')).toThrow(/COH/);
    expect(chain.state('lys').geassed).toBe(true);
  });
});

describe('débit des ressources (source de vérité : contexte)', () => {
  it('des callbacks jetants laissent la chaîne intacte : geassed reste false', () => {
    const chain = makeChain({
      settings: { envyGazeOwned: true },
      spendCoherence: () => {
        throw new Error('Pas assez de cohérence.');
      },
      spendMana: () => {
        throw new Error('Pas assez de mana.');
      },
    });
    chain.state('lys').convoitise = 100;
    expect(() => chain.geass('lys', FULL)).toThrow(/cohérence/);
    expect(chain.state('lys').geassed).toBe(false);
    expect(chain.state('lys').allegiance).not.toBe('geass');
    expect(chain.state('lys').psyche ?? 0).toBe(0);
    expect(chain.journal.filter((event) => event.type === 'NPC_GEASSED')).toHaveLength(0);
  });
});
