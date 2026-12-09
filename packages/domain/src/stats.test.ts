import { describe, expect, it } from 'vitest';
import {
  defaultPrimaryStats,
  normalizeAffinities,
  normalizePrimaryStats,
  resolveEffectValue,
  statModifier,
} from './stats.js';
import {
  invasionThreatBudget,
  maxRaiderLevel,
  raiderThreatCost,
  validRaiderComposition,
} from './invasion.js';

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
    expect(resolveEffectValue(10, { id: 'strength', favorable: 'higher' }, [
      { id: 'class', target: 'strength', value: 2, unit: 'points', source: 'class', duration: 'permanent', stacking: 'additive' },
      { id: 'status', target: 'strength', value: 50, unit: 'percent', source: 'status', duration: 2, stacking: 'additive' },
    ])).toBe(18);
  });

  it('groups additive percentages and composes explicitly multiplicative factors', () => {
    const additivePercent = [
      { id: 'a', target: 'strength', value: 20, unit: 'percent', source: 'trait', duration: 'permanent', stacking: 'additive' },
      { id: 'b', target: 'strength', value: 20, unit: 'percent', source: 'gear', duration: 'permanent', stacking: 'additive' },
    ] as const;
    expect(resolveEffectValue(100, { id: 'strength', favorable: 'higher' }, additivePercent)).toBe(140);
    expect(resolveEffectValue(100, { id: 'strength', favorable: 'higher' }, [
      { ...additivePercent[0], stacking: 'multiplicative' },
      { ...additivePercent[1], stacking: 'multiplicative' },
    ])).toBe(144);
    expect(resolveEffectValue(100, { id: 'strength', favorable: 'higher' }, [
      { id: 'a', target: 'strength', value: 1.2, unit: 'multiplier', source: 'trait', duration: 1, stacking: 'multiplicative' },
      { id: 'b', target: 'strength', value: 1.2, unit: 'multiplier', source: 'gear', duration: 1, stacking: 'multiplicative' },
    ])).toBe(144);
  });

  it('filters exact targets and applies points, percentages and multipliers in that order', () => {
    const effects = [
      { id: 'points', target: 'strength', value: 10, unit: 'points', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'wrong-target', target: 'magic', value: 999, unit: 'points', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'percent', target: 'strength', value: 50, unit: 'percent', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'multiplier', target: 'strength', value: 2, unit: 'multiplier', source: 'trait', duration: 1, stacking: 'multiplicative' },
    ] as const;
    const snapshot = structuredClone(effects);
    expect(resolveEffectValue(10, { id: 'strength', favorable: 'higher' }, effects)).toBe(60);
    expect(effects).toEqual(snapshot);
  });

  it('selects best by the target direction and non-stackable by stable id', () => {
    const penalties = [
      { id: 'harsh', target: 'strength', value: -5, unit: 'points', source: 'curse', duration: 1, stacking: 'best' },
      { id: 'mild', target: 'strength', value: -2, unit: 'points', source: 'curse', duration: 1, stacking: 'best' },
    ] as const;
    expect(resolveEffectValue(10, { id: 'strength', favorable: 'higher' }, penalties)).toBe(8);
    expect(resolveEffectValue(10, { id: 'cost', favorable: 'lower' }, [
      { ...penalties[0], target: 'cost', value: 5 },
      { ...penalties[1], target: 'cost', value: 2 },
    ])).toBe(12);

    const exclusive = [
      { id: 'z-source', target: 'strength', value: 20, unit: 'points', source: 'z', duration: 1, stacking: 'non-stackable' },
      { id: 'a-source', target: 'strength', value: 3, unit: 'points', source: 'a', duration: 1, stacking: 'non-stackable' },
    ] as const;
    const target = { id: 'strength', favorable: 'higher' } as const;
    expect(resolveEffectValue(10, target, exclusive)).toBe(13);
    expect(resolveEffectValue(10, target, [...exclusive].reverse())).toBe(13);
  });

  it('ignores non-finite values and applies bounds once after all units', () => {
    const effects = [
      { id: 'nan', target: 'strength', value: Number.NaN, unit: 'points', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'positive-infinity', target: 'strength', value: Infinity, unit: 'points', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'negative-infinity', target: 'strength', value: -Infinity, unit: 'percent', source: 'trait', duration: 1, stacking: 'additive' },
      { id: 'negative', target: 'strength', value: -20, unit: 'points', source: 'curse', duration: 1, stacking: 'additive' },
      { id: 'scale', target: 'strength', value: 50, unit: 'percent', source: 'trait', duration: 1, stacking: 'additive' },
    ] as const;
    const target = { id: 'strength', favorable: 'higher' } as const;
    expect(resolveEffectValue(10, target, effects, { min: 0, max: 5 })).toBe(0);
    expect(resolveEffectValue(10, target, effects)).toBe(-15);
  });
});

describe('invasion guardrails', () => {
  it('never permits a raider more than two levels over the player', () => {
    expect(maxRaiderLevel(1, 20)).toBe(3);
    expect(maxRaiderLevel(5, 20)).toBe(7);
    const input = { playerLevel: 1, difficulty: 'brutal' as const, searchHeat: 4 };
    const available = ['hunter', 'sorcerer', 'knight', 'warrior'];
    expect(validRaiderComposition([{ archetypeId: 'hunter', level: 3 }], input, 20, available)).toBe(true);
    expect(validRaiderComposition([{ archetypeId: 'hunter', level: 4 }], input, 20, available)).toBe(false);
    expect(invasionThreatBudget(input)).toBeGreaterThan(0);
  });

  it('validates final group size, available archetypes, difficulty, heat and elite threat costs', () => {
    const archetypes = ['hunter', 'sorcerer', 'knight', 'warrior'];
    const casual = { playerLevel: 2, difficulty: 'casual' as const, searchHeat: 0 };
    const brutal = { playerLevel: 2, difficulty: 'brutal' as const, searchHeat: 4 };
    expect(validRaiderComposition([
      { archetypeId: 'hunter', level: 1 },
    ], casual, 20, archetypes)).toBe(true);
    expect(validRaiderComposition([
      { archetypeId: 'hunter', level: 2 },
      { archetypeId: 'sorcerer', level: 2 },
      { archetypeId: 'knight', level: 2 },
    ], casual, 20, archetypes)).toBe(false);
    expect(validRaiderComposition(archetypes.map((archetypeId) => ({
      archetypeId,
      level: 1,
    })), brutal, 20, archetypes)).toBe(false);
    expect(validRaiderComposition([
      { archetypeId: 'hunter', level: 3, elite: true },
      { archetypeId: 'sorcerer', level: 3, elite: true },
      { archetypeId: 'knight', level: 3 },
    ], brutal, 20, archetypes)).toBe(false);
    expect(validRaiderComposition([
      { archetypeId: 'missing', level: 1 },
    ], brutal, 20, archetypes)).toBe(false);
    expect(raiderThreatCost(2, true)).toBe(4);
    expect(invasionThreatBudget(brutal)).toBeGreaterThan(invasionThreatBudget(casual));
  });
});
