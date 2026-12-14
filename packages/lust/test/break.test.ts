import { describe, expect, it } from 'vitest';
import { NTR_TUNING } from '../src/bond.js';
import { HOLDER_ID, makeChain } from './fixtures/npcs.js';

function prepare(chain: ReturnType<typeof makeChain>): void {
  chain.state('miri').attachment = 100;
  chain.state('miri').convoitise = 100;
}

describe('break yandere', () => {
  it('est impossible sans 100 d\u2019attachement et 100 de convoitise', () => {
    const chain = makeChain();
    chain.state('miri').attachment = 99;
    chain.state('miri').convoitise = 100;
    expect(() => chain.break('miri', { outcome: 'kill', roll: 0 })).toThrow(/100 d'attachement/);
    chain.state('miri').attachment = 100;
    chain.state('miri').convoitise = 99;
    expect(() => chain.break('miri', { outcome: 'kill', roll: 0 })).toThrow(/100 de convoitise/);
    expect(chain.state('miri').brokenAtDay).toBeNull();
  });

  it('propose trois issues exclusives, une seule par PNJ', () => {
    const outcomes = ['denounce', 'sabotage', 'kill'] as const;
    for (const outcome of outcomes) {
      const chain = makeChain();
      prepare(chain);
      const result = chain.break('miri', { outcome, roll: 0 });
      expect(result.outcome).toBe(outcome);
      expect(result.yandere).toBe(true);
      expect(chain.dto('miri').breakOptions).toEqual([]);
      expect(() => chain.break('miri', { outcome, roll: 0 })).toThrow(
        outcome === 'kill' ? /est morte/ : /déjà vécu son break/,
      );
    }
  });

  it('Dénoncer expose la faction, Saboter réduit les défenses de 25 %, sans mort', () => {
    const chain = makeChain();
    prepare(chain);
    const denounced = chain.break('miri', { outcome: 'denounce', roll: 0 });
    expect(denounced.factionExposed).toBe('guild');
    expect(denounced.killed).toBe(false);
    expect(denounced.defenseCutPercent).toBe(0);

    const chain2 = makeChain();
    prepare(chain2);
    const sabotaged = chain2.break('miri', { outcome: 'sabotage', roll: 0 });
    expect(sabotaged.defenseCutPercent).toBe(NTR_TUNING.break.sabotageDefenseCutPercent);
    expect(chain2.deadIds).toHaveLength(0);
  });

  it('Tuer l\u2019ancien amant : PNJ DEAD persisté, NPC_KILLED et HOLDER_BECOMES_RIVAL émis', () => {
    const chain = makeChain();
    prepare(chain);
    const killed = chain.break('miri', { outcome: 'kill', roll: 0 });
    expect(killed.killed).toBe(true);
    expect(killed.reputationPenalty).toBe(-NTR_TUNING.break.killReputationPenalty);
    expect(killed.damageBonusPercent).toBe(NTR_TUNING.break.yandereDamageBonusPercent);
    expect(chain.deadIds).toEqual(['miri']);
    expect(chain.state('miri').brokenAtDay).toBe(1);
    expect(chain.dto('miri').dead).toBe(true);
    const types = chain.journal.map((event) => event.type);
    expect(types).toContain('NPC_BROKEN');
    expect(types).toContain('NPC_KILLED');
    expect(types).toContain('HOLDER_BECOMES_RIVAL');
    expect(chain.rivalries).toEqual([
      { holderId: HOLDER_ID, npcId: 'miri', sinceDay: 1 },
    ]);
  });

  it('refuse toute action NTR sur un PNJ morte', () => {
    const chain = makeChain();
    prepare(chain);
    chain.break('miri', { outcome: 'kill', roll: 0 });
    expect(() => chain.infiltrate('miri', { action: 'trap', roll: 0 })).toThrow(/est morte/);
    expect(() => chain.geass('miri', { coherence: 20, mana: 10, roll: 0 })).toThrow(/est morte/);
  });

  it('tire la ligne du pool de l\u2019issue, jamais de prose dans le code', () => {
    const chain = makeChain();
    prepare(chain);
    const result = chain.break('miri', { outcome: 'sabotage', roll: 0.5 });
    expect(typeof result.line).toBe('string');
    expect(result.line.length).toBeGreaterThan(0);
  });
});
