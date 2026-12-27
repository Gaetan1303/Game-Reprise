import { describe, expect, it } from 'vitest';
import { maxRaiderLevel, raiderThreatCost } from '../../../../../packages/domain/src/invasion.js';
import { planRaiderLevelBonuses, planRaiderProfileIds } from './planning.js';
import { HISTORICAL_RAIDER_CLASS_IDS, migrateLegacyRaiderProfileIndexes, raiderClassCatalog, raiderClassFor, raiderRoster } from './profileRegistry.js';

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

describe('raider métier catalogue and persisted identities', () => {
  it('requires a profile and complete character sheet for every explicit class', () => {
    expect(raiderClassCatalog.length).toBe(HISTORICAL_RAIDER_CLASS_IDS.length);
    for (const definition of raiderClassCatalog) {
      expect(definition.profile.id).toBe(definition.id);
      expect(definition.sheet.stats).toBeDefined();
      expect(definition.profile.resistances).toEqual(expect.objectContaining({ damage: expect.any(Number), lust: expect.any(Number), control: expect.any(Number) }));
    }
  });

  it('does not make a class playable just because an image folder exists', () => {
    expect(raiderClassFor('bandit')).toBeUndefined();
    expect(raiderRoster.some(definition => definition.id === 'cultivatrice')).toBe(false);
    expect(raiderClassFor('cultivatrice')?.selectableForRaids).toBe(false);
  });

  it('plans stable métier IDs and migrates legacy indexes in their historical order', () => {
    const roster = ['hunter', 'alchemist', 'knight'];
    const planned = planRaiderProfileIds(20, 214, roster);
    expect(planned.every(id => roster.includes(id))).toBe(true);
    expect(planRaiderProfileIds(20, 214, [...roster])).toEqual(planned);
    expect(migrateLegacyRaiderProfileIndexes([0, 6, 2, 9, 10, 12, 20])).toEqual([
      'hunter', 'alchemist', 'knight', 'brawler', 'archer', 'cultivatrice', 'villageois',
    ]);
    expect(() => migrateLegacyRaiderProfileIndexes([21])).toThrow(/legacy raider class index/);
  });
});
