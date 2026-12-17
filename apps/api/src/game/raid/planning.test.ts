import { describe, expect, it } from 'vitest';
import { maxRaiderLevel, raiderThreatCost } from '../../../../../packages/domain/src/invasion.js';
import { planRaiderLevelBonuses } from './planning.js';

describe('planRaiderLevelBonuses', () => {
  it('draws levels between 1 and the cap (hero level + 2), never above', () => {
    const cap = maxRaiderLevel(1, 20);
    expect(cap).toBe(3);
    for (let seed = 1; seed <= 300; seed += 1) {
      for (const bonus of planRaiderLevelBonuses(3, 99, cap, seed)) {
        expect(1 + bonus).toBeGreaterThanOrEqual(1);
        expect(1 + bonus).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('is not always at the cap: every level from 1 to the cap shows up', () => {
    const cap = maxRaiderLevel(1, 20);
    const seen = new Set<number>();
    for (let seed = 1; seed <= 300; seed += 1) {
      for (const bonus of planRaiderLevelBonuses(1, 99, cap, seed)) seen.add(1 + bonus);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('keeps the total threat cost inside the budget', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const budget = 4 + (seed % 5);
      const count = 1 + (seed % 3);
      const bonuses = planRaiderLevelBonuses(count, budget, 7, seed);
      const total = bonuses.reduce((sum, bonus) => sum + raiderThreatCost(bonus + 1), 0);
      expect(total).toBeLessThanOrEqual(Math.max(count, budget));
    }
  });

  it('is deterministic for a given seed', () => {
    expect(planRaiderLevelBonuses(4, 20, 8, 42)).toEqual(planRaiderLevelBonuses(4, 20, 8, 42));
  });
});
