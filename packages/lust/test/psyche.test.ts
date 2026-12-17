import { describe, expect, it } from 'vitest';
import { NTR_TUNING, normalizeNpcChainSnapshot } from '../src/index.js';
import { LYS, SYLAS, makeChain } from './fixtures/npcs.js';

describe('rupture psychique et corruption du clergé', () => {
  it('l\u2019hypnose répétée remplit la jauge de psyché jusqu\u2019à la rupture', () => {
    const chain = makeChain();
    for (let i = 0; i < 3; i += 1) {
      const result = chain.hypnotize(LYS.id, { heroMent: 40, tick: i * 10, roll: 0 });
      expect(result.success).toBe(true);
    }
    const bond = chain.state(LYS.id);
    expect(bond.psyche).toBe(NTR_TUNING.psyche.hypnosisHit * 3);
    expect(bond.psycheBrokenAtDay ?? null).toBeNull();
    chain.hypnotize(LYS.id, { heroMent: 40, tick: 30, roll: 0 });
    expect(bond.psyche).toBe(100);
    expect(bond.psycheBrokenAtDay).not.toBeNull();
    const dto = chain.dto(LYS.id);
    expect(dto.psyche).toBe(100);
    expect(dto.psycheBroken).toBe(true);
  });

  it('la corruption refuse non-clergé, psyché intacte et double corruption, réussit sur une brisée', () => {
    const chain = makeChain();
    // LYS n'appartient pas au clergé : refus explicite.
    expect(() => chain.corrupt(LYS.id, { roll: 0 })).toThrow(/clergé/i);
    // SYLAS est du clergé, mais sa psyché est intacte : refus explicite.
    expect(() => chain.corrupt(SYLAS.id, { roll: 0 })).toThrow(/brisée/i);
    // Psyché brisée manuellement (comme après des hypnoses réussies).
    const bond = chain.state(SYLAS.id);
    bond.psyche = 100;
    bond.psycheBrokenAtDay = 3;
    // Échec du tirage : suspicion en hausse, pas de corruption.
    const failed = chain.corrupt(SYLAS.id, { roll: 0.999 });
    expect(failed.success).toBe(false);
    expect(bond.suspicion).toBe(NTR_TUNING.psyche.corruptSuspicionGain);
    const ok = chain.corrupt(SYLAS.id, { roll: 0 });
    expect(ok.success).toBe(true);
    expect(bond.corrupted).toBe(true);
    expect(chain.dto(SYLAS.id).corrupted).toBe(true);
    expect(() => chain.corrupt(SYLAS.id, { roll: 0 })).toThrow(/messe noire/i);
  });

  it('la normalisation conserve psyche, psycheBrokenAtDay, corrupted et corruptedAtDay', () => {
    const snapshot = normalizeNpcChainSnapshot({
      day: 5,
      tick: 2,
      states: [{
        npcId: 'lys',
        attachment: 10,
        convoitise: 5,
        allegiance: 'contested',
        holderId: null,
        hypnoUntilTick: 0,
        infiltrated: false,
        discretion: 100,
        suspicion: 3,
        geassed: false,
        brokenAtDay: null,
        stolenAtDay: null,
        psyche: 250,
        psycheBrokenAtDay: 4,
        corrupted: true,
        corruptedAtDay: 5,
      }],
    }, 5);
    const state = snapshot.states[0];
    expect(state.psyche).toBe(100);
    expect(state.psycheBrokenAtDay).toBe(4);
    expect(state.corrupted).toBe(true);
    expect(state.corruptedAtDay).toBe(5);
    // Champs absents des vieilles sauvegardes : valeurs par défaut.
    const legacy = normalizeNpcChainSnapshot({ day: 1, tick: 0, states: [{ npcId: 'lys' }] }, 1);
    expect(legacy.states[0].psyche).toBe(0);
    expect(legacy.states[0].psycheBrokenAtDay ?? null).toBeNull();
    expect(legacy.states[0].corrupted).toBe(false);
  });
});
