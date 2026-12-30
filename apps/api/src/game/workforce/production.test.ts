import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { applyGlobalAction } from '../commands/global.js';
import { consumeDayMinutes } from '../city/state.js';
import { syncWorkforce } from './clock.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { addMaterials, dungeonMaterials, materialsCap } from '../systems/materials.js';

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

it('crédite les matériaux nommés, conserve les fractions et respecte le plafond', () => {
  const state = setup();
  state.buildings.set('quarry', 1);
  const initial = dungeonMaterials(state);
  consumeDayMinutes(state, 17);
  syncWorkforce(state);
  expect(dungeonMaterials(state)).toBe(initial);
  const copy = restoreSave(state, exportSave(state));
  consumeDayMinutes(state, 463);
  syncWorkforce(state);
  for (const step of [43, 60, 60, 60, 60, 60, 60, 60]) {
    consumeDayMinutes(copy, step);
    syncWorkforce(copy);
  }
  expect(copy.dungeon).toEqual(state.dungeon);
  expect(copy.domainInventory).toEqual(state.domainInventory);
  expect(copy.city.history).toEqual(state.city.history);
  expect(dungeonMaterials(state)).toBeGreaterThan(initial);
  addMaterials(state, materialsCap(state));
  consumeDayMinutes(state, 60);
  syncWorkforce(state);
  expect(dungeonMaterials(state)).toBe(materialsCap(state));
});

it('respecte le budget, suspend le travail pendant la mission et reprend à son échéance', () => {
  const state = setup();
  const slave = state.dungeon.slaves.get('slave-1')!;
  state.buildings.set('quarry', 1);
  const gold = state.dungeon.gold;
  applyGlobalAction(state, 'workforce-policy', { budget: 5, version: state.dungeon.version });
  applyGlobalAction(state, 'workforce-schedule', { version: state.dungeon.version, slaveId: slave.id,
    shifts: [{ start: 480, end: 720, activity: 'explorer', priority: 1 }] });
  consumeDayMinutes(state, 120);
  syncWorkforce(state);
  expect(state.dungeon.gold).toBe(gold - 5n);
  expect(slave.career!.skills.collector).toBeUndefined();
  expect(state.missions!.missions).toHaveLength(1);
  consumeDayMinutes(state, 240);
  syncWorkforce(state);
  expect(state.missions!.missions[0]!.result).toBeTruthy();
  expect(slave.career!.skills.collector?.xp).toBeGreaterThan(0);
  expect(state.dungeon.workforce!.budget).toBe(0);
  const result = exportSave(state);
  syncWorkforce(state);
  expect(exportSave(state)).toBe(result);
});
