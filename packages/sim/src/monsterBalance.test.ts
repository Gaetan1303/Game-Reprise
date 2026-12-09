import { describe, expect, it } from 'vitest';
import { monsters } from '../../content/src/monsters.js';
import { simulateMonsterAgainstReference } from './monsterBalance.js';

describe('monster power simulations', () => {
  it('compares every base monster against the same seeded raider cohort', () => {
    const results = monsters.map((monster) => ({
      id: monster.id,
      metrics: simulateMonsterAgainstReference(monster, 16),
    }));

    expect(results).toHaveLength(monsters.length);
    for (const { id, metrics } of results) {
      expect(metrics.runs, id).toBe(16);
      expect(metrics.monsterWinRate, id).toBeGreaterThanOrEqual(0);
      expect(metrics.monsterWinRate, id).toBeLessThanOrEqual(1);
      expect(metrics.averageDurationRounds, id).toBeGreaterThan(0);
      expect(metrics.averageRaiderHpRemaining, id).toBeGreaterThanOrEqual(0);
      expect(metrics.averageRaiderLust, id).toBeGreaterThanOrEqual(0);
      expect(metrics.averageMonsterHpRemaining, id).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(results.map(({ metrics }) => metrics.averageRaiderLust)).size)
      .toBeGreaterThan(1);
    expect(simulateMonsterAgainstReference(monsters[0]!, 16)).toEqual(results[0]!.metrics);
  });
});
