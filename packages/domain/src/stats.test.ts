import { describe, expect, it } from 'vitest';
import {
  defaultPrimaryStats,
  normalizeAffinities,
  normalizePrimaryStats,
  resolveEffectValue,
  statModifier,
} from './stats.js';
import { invasionThreatBudget, maxRaiderLevel, validRaiderComposition } from './invasion.js';

describe('canonical statistics', () => {
  it('migrates legacy hero values once and initializes new values at base', () => {
    expect(normalizePrimaryStats({ might: 12, cunning: 11, arcane: 13 })).toEqual({
      strength: 12, espionage: 11, magic: 13, craft: 8, diplomacy: 8, command: 8,
    });
    expect(normalizePrimaryStats(defaultPrimaryStats())).toEqual(defaultPrimaryStats());
    expect(normalizeAffinities({ ESP: 25, ESE: 4 })).toEqual({ ESP: 20, ESE: 4, TRA: 0 });
  });

  it('uses the shared RPG modifier and a single effect order', () => {
    expect(statModifier(8)).toBe(-1);
    expect(statModifier(18)).toBe(4);
    expect(resolveEffectValue(10, [
      { id: 'class', target: 'strength', value: 2, unit: 'points', source: 'class', duration: 'permanent', stacking: 'additive' },
      { id: 'status', target: 'strength', value: 50, unit: 'percent', source: 'status', duration: 2, stacking: 'additive' },
    ])).toBe(18);
  });
});

describe('invasion guardrails', () => {
  it('never permits a raider more than two levels over the player', () => {
    expect(maxRaiderLevel(1, 20)).toBe(3);
    expect(maxRaiderLevel(5, 20)).toBe(7);
    const input = { playerLevel: 1, difficulty: 'brutal' as const, searchHeat: 4 };
    expect(validRaiderComposition([3], input, 20)).toBe(true);
    expect(validRaiderComposition([4], input, 20)).toBe(false);
    expect(invasionThreatBudget(input)).toBeGreaterThan(0);
  });
});
