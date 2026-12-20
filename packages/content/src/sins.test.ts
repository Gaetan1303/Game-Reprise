import { describe, expect, it } from 'vitest';
import {
  SIN_CROSSOVER_PG_REWARD,
  SIN_CROWN_PG_REWARD,
  SIN_IDS,
  SIN_QUEST_IV_PG_REWARD,
  SIN_RANK_PG_COST,
  SIN_TIER_LEVEL,
  SIN_TIER_PG_REWARDS,
  SIN_TIER_TAINT,
  sinBranchIdsOf,
  sinBranchNodesOf,
  sinCrossovers,
  sinTalents,
  sinTalentsOfSin,
  sinTrunkOf,
} from './sins.js';

describe('Sin catalogue integrity', () => {
  it('exposes exactly 42 unique three-segment talent ids', () => {
    expect(sinTalents).toHaveLength(42);
    const ids = new Set(sinTalents.map((talent) => talent.id));
    expect(ids.size).toBe(42);
    for (const id of ids) {
      expect(id.split('.')).toHaveLength(3);
    }
  });

  it('has 7 trunks, 14 first-branch nodes, 14 second-branch nodes and 7 crowns', () => {
    const trunks = sinTalents.filter((talent) => talent.branchId === 'trunk');
    const crowns = sinTalents.filter((talent) => talent.branchId === 'crown');
    const branches = sinTalents.filter(
      (talent) => talent.branchId !== 'trunk' && talent.branchId !== 'crown',
    );
    expect(trunks).toHaveLength(7);
    expect(crowns).toHaveLength(7);
    expect(branches.filter((talent) => talent.sinTier === 2)).toHaveLength(14);
    expect(branches.filter((talent) => talent.sinTier === 3)).toHaveLength(14);
    for (const sinId of SIN_IDS) {
      expect(sinTrunkOf(sinId).sinTier).toBe(1);
      expect(sinBranchIdsOf(sinId)).toHaveLength(2);
      for (const branchId of sinBranchIdsOf(sinId)) {
        expect(sinBranchNodesOf(sinId, branchId)).toHaveLength(2);
      }
    }
  });

  it('declares the four crossovers between pairs of sins', () => {
    expect(sinCrossovers).toHaveLength(4);
    for (const crossover of sinCrossovers) {
      expect(crossover.id.startsWith('cross.')).toBe(true);
      expect(crossover.sinIds).toHaveLength(2);
      expect(crossover.sinIds[0]).not.toBe(crossover.sinIds[1]);
    }
  });

  it('keeps sinTier coherent with taintRequired and the tier thresholds', () => {
    for (const talent of sinTalents) {
      expect(talent.taintRequired).toBe(SIN_TIER_TAINT[talent.sinTier]);
    }
    expect(SIN_TIER_LEVEL[1]).toBe(2);
    expect(SIN_TIER_LEVEL[2]).toBe(6);
    expect(SIN_TIER_LEVEL[3]).toBe(10);
    expect(SIN_TIER_LEVEL[4]).toBe(16);
  });

  it('never types a sin node as an ultimate', () => {
    for (const talent of sinTalents) {
      expect(['passive', 'active', 'reaction', 'knowledge', 'ritual']).toContain(talent.kind);
    }
    for (const crown of sinTalents.filter((talent) => talent.branchId === 'crown')) {
      expect(['passive', 'knowledge']).toContain(crown.kind);
    }
  });

  it('prices full mastery at 92 PG and guarantees 95 PG of rewards', () => {
    let cost = 0;
    for (const talent of sinTalents) {
      for (let rank = 1; rank <= talent.maxRank; rank += 1) {
        cost += rank === 1
          ? (talent.branchId === 'crown' ? SIN_RANK_PG_COST.crown : SIN_RANK_PG_COST.first)
          : rank === 2 ? SIN_RANK_PG_COST.second : SIN_RANK_PG_COST.third;
      }
    }
    cost += sinCrossovers.length * SIN_RANK_PG_COST.crossover;
    expect(cost).toBe(92);

    const rewards
      = SIN_IDS.length * (SIN_TIER_PG_REWARDS[1] + SIN_TIER_PG_REWARDS[2] + SIN_TIER_PG_REWARDS[3])
      + SIN_IDS.length * SIN_QUEST_IV_PG_REWARD
      + SIN_IDS.length * SIN_CROWN_PG_REWARD
      + sinCrossovers.length * SIN_CROSSOVER_PG_REWARD;
    expect(rewards).toBe(95);
    expect(rewards).toBeGreaterThanOrEqual(cost);
  });

  it('documents every unrouted node behind an explicit feature flag', () => {
    const wired = new Set([
      'lust.trunk.appetite',
      'lust.hands.fingers',
      'lust.hands.edge',
      'lust.mold.flesh-mold',
      'lust.mold.living-onahole',
      'pride.trunk.carriage',
      'gluttony.trunk.throat',
      'envy.trunk.gaze',
      'sloth.trunk.abandon',
      'sloth.rest.nap',
      'wrath.trunk.heavy-hand',
      'wrath.correct.correction',
      'wrath.correct.mark',
      'wrath.break.break',
      'wrath.break.carnal-rage',
    ]);
    for (const talent of sinTalents) {
      if (wired.has(talent.id)) {
        expect(talent.featureFlag).toBeUndefined();
      } else {
        expect(talent.featureFlag).toBeDefined();
      }
    }
  });

  it('covers every sin with a trunk and two two-node branches', () => {
    for (const sinId of SIN_IDS) {
      expect(sinTalentsOfSin(sinId)).toHaveLength(6);
    }
  });
});
