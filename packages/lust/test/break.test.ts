import { describe, expect, it } from 'vitest';
import { NTR_TUNING } from '../src/bond.js';
import { HOLDER_ID, makeChain, MIRI } from './fixtures/npcs.js';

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
      expect(() =>
         chain.break('miri', { outcome, roll: 0 })
         ).toThrow(/déjà vécu son break/);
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

  it('Tuer l’ancien amant : décès du partenaire, Miri vivante', () => {
    const chain = makeChain();
    prepare(chain);
    const killed = chain.break('miri', { outcome: 'kill', roll: 0 });

    expect(killed.killed).toBe(false);
    expect(killed.holderKilled).toBe(HOLDER_ID);
    expect(killed.reputationDelta).toBe(-NTR_TUNING.break.killReputationPenalty);
    expect(killed.damageBonusPercent).toBe(NTR_TUNING.break.yandereDamageBonusPercent);
    expect(chain.deadIds).toEqual([HOLDER_ID]);
    expect(chain.state('miri').brokenAtDay).toBe(1);
    expect(chain.dto('miri').dead).toBe(false);

    const types = chain.journal.map(event => event.type);
    expect(types).toContain('NPC_BROKEN');
    expect(types).toContain('NPC_KILLED');
    expect(types).not.toContain('HOLDER_BECOMES_RIVAL');
    expect(chain.rivalries).toEqual([]);
  });

  it('refuse toute action NTR sur un PNJ morte', () => {
    const chain = makeChain();
    prepare(chain);
    chain.break('miri', { outcome: 'kill', roll: 0 });
    expect(() => chain.infiltrate('miri', { action: 'trap', roll: 0 })).toThrow(/jamais subi d'emprise/);
    expect(() => chain.geass('miri', { coherence: 20, mana: 10, roll: 0 })).toThrow(/talent .*geass/);
  });

  it('tire la ligne du pool de l\u2019issue, jamais de prose dans le code', () => {
    const chain = makeChain();
    prepare(chain);
    const result = chain.break('miri', { outcome: 'sabotage', roll: 0.5 });
    expect(typeof result.line).toBe('string');
    expect(result.line.length).toBeGreaterThan(0);
  });

  it('soumet une PNJ broken sur la voie Love et récompense dévotion et cohérence', () => {
    const chain = makeChain();
    prepare(chain);
    chain.break('miri', { outcome: 'sabotage', roll: 0 });
    const result = chain.satisfy('miri', { roll: 0 });
    expect(result.success).toBe(true);
    expect(result.route).toBe('love');
    expect(result.devotionGain).toBe(NTR_TUNING.satisfy.devotionGain);
    expect(result.coherenceGain).toBe(NTR_TUNING.satisfy.coherenceGain);
    expect(chain.dto('miri')).toMatchObject({ devotion: result.devotion, satisfyCount: 1 });
  });

  it('soumet une PNJ dont le break a tué le partenaire sur la voie Yandere', () => {
    const chain = makeChain();
    prepare(chain);
    chain.break('miri', { outcome: 'kill', roll: 0 });
    const result = chain.satisfy('miri', { roll: 0 });
    expect(result.route).toBe('yandere');
    expect(result.success).toBe(true);
    expect(result.line).toBeTruthy();
  });

  it('refuse la soumission avant un break', () => {
    const chain = makeChain();
    expect(() => chain.satisfy('miri', { roll: 0 })).toThrow(/broken/i);
  });

  it('laisse la voie yandere pouvoir échouer : chance sous 100', () => {
    expect(NTR_TUNING.satisfy.yandereChance).toBeLessThan(100);
    const chain = makeChain();
    prepare(chain);
    chain.break('miri', { outcome: 'kill', roll: 0 });
    const missed = chain.satisfy('miri', { roll: 0.95 });
    expect(missed.route).toBe('yandere');
    expect(missed.success).toBe(false);
    expect(missed.chance).toBe(NTR_TUNING.satisfy.yandereChance);
    const hit = chain.satisfy('miri', { roll: 0.9 });
    expect(hit.success).toBe(true);
  });
});

describe('break : gates et chance', () => {
  it('un détenteur identique au PNJ : kill absent des options, dénoncer et saboter restent possibles', () => {
    const chain = makeChain();
    chain.register({ ...MIRI, id: 'selene', name: 'Séléné', holderId: 'selene', essential: false });
    chain.state('selene').attachment = 100;
    chain.state('selene').convoitise = 100;
    expect(chain.dto('selene').breakOptions).toEqual(['denounce', 'sabotage']);
    expect(() => chain.break('selene', { outcome: 'kill', roll: 0 }))
      .toThrow(/Aucun ancien partenaire vivant/);
    const result = chain.break('selene', { outcome: 'sabotage', roll: 0 });
    expect(result.success).toBe(true);
  });

  it('l\u2019emprise active donne le bonus de chance, plafonné à 100', () => {
    const chain = makeChain();
    prepare(chain);
    chain.hypnotize('miri', { heroMent: 10, tick: 0, roll: 0 });
    const result = chain.break('miri', { outcome: 'sabotage', roll: 0 });
    expect(result.chance).toBe(NTR_TUNING.break.baseChance + NTR_TUNING.break.activeHypnosisBonus);
    expect(result.chance).toBeLessThanOrEqual(NTR_TUNING.break.maxChance);
  });
});
