import { describe, expect, it } from 'vitest';
import {
  applyGlobalAction,
  createGameState,
  exportSave,
  restoreSave,
} from '../gameState.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  return state;
}

describe('equipment system', () => {
  it('equips compatible instances in the active loadout and preserves replacements', () => {
    const state = readyState();
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'oathblade' });
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'nexus-focus' });
    const loadout = state.player.equipmentState.loadouts[0]!;
    expect(loadout.slots.weapon).toBe('hero-oathblade');
    expect(loadout.slots.seal).toBe('hero-nexus-focus');
    expect(state.player.equippedEquipmentId).toBe('nexus-focus');
  });

  it('rejects an incompatible required level without mutating the loadout', () => {
    const state = readyState();
    const before = structuredClone(state.player.equipmentState);
    expect(() => applyGlobalAction(state, 'equip-equipment', {
      instanceId: 'hero-nexus-focus',
      equipmentId: 'nexus-focus',
    })).toThrow(/level 2/i);
    expect(state.player.equipmentState).toEqual(before);
  });

  it('creates, activates and rejects an incomplete loadout atomically', () => {
    const state = readyState();
    applyGlobalAction(state, 'create-equipment-loadout', { name: 'Exploration' });
    const loadout = state.player.equipmentState.loadouts.at(-1)!;
    expect(loadout.name).toBe('Exploration');
    applyGlobalAction(state, 'activate-equipment-loadout', { loadoutId: loadout.id });
    expect(state.player.equipmentState.activeLoadoutId).toBe(loadout.id);
    loadout.slots.weapon = 'missing-instance';
    expect(() => applyGlobalAction(state, 'activate-equipment-loadout', { loadoutId: loadout.id }))
      .toThrow(/unavailable/i);
    expect(state.player.equipmentState.activeLoadoutId).toBe(loadout.id);
  });

  it('preserves equipment instances and loadouts through save and restore', () => {
    const state = readyState();
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'oathblade' });
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player.equipmentState).toEqual(state.player.equipmentState);
  });
});
