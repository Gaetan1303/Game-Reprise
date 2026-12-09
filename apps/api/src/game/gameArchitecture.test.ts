import { describe, expect, it } from 'vitest';
import { gamePhaseOf } from './lifecycle/gamePhase.js';
import { assertBuildingTransition, currentBuildingUpkeep } from './systems/buildingSystem.js';
import { normalizeItemStock } from './persistence/saveValidator.js';

describe('extracted game rules', () => {
  it('derives business phase independently from a UI view', () => {
    expect(gamePhaseOf({ setupComplete: false, activeRaid: null })).toBe('setup');
    expect(gamePhaseOf({ setupComplete: true, activeRaid: null })).toBe('management');
    expect(gamePhaseOf({ setupComplete: true, activeRaid: { complete: false } })).toBe('raid');
    expect(gamePhaseOf({ setupComplete: true, activeRaid: { complete: true } })).toBe('raid-result');
  });

  it('only charges upkeep for constructed levels and rejects level-zero upgrades', () => {
    expect(currentBuildingUpkeep([{ id: 'a', maxLevel: 3, upkeepPerLevel: 10 }], () => 0)).toBe(0);
    expect(() => assertBuildingTransition('upgrade-building', 0, 3)).toThrow('not available');
    expect(() => assertBuildingTransition('upgrade-building', 1, 3)).not.toThrow();
  });

  it('keeps only known, positive, safe stock quantities', () => {
    expect(normalizeItemStock({ valid: 1, unknown: 2, negative: -1 }, (id) => id === 'valid')).toEqual({ valid: 1 });
  });
});
