import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { applyGlobalAction } from '../commands/global.js';
import { resolveEndDay } from '../systems/endDay.js';
import { addMaterials, dungeonMaterials } from '../systems/materials.js';

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

it('rejette les références et les montants invalides sans modifier la partie', () => {
  const state = setup();
  applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
  const before = exportSave(state);
  const save = JSON.parse(before);
  save.dungeon.workforce.orders[0].target = 'absent';
  expect(() => restoreSave(state, JSON.stringify(save))).toThrow(/intendance/);
  save.dungeon.workforce.orders[0].target = 'workshop';
  save.dungeon.workforce.orders[0].inputs[0].quantity++;
  expect(() => restoreSave(state, JSON.stringify(save))).toThrow(/intendance/);
  expect(exportSave(state)).toBe(before);
});

it('restaure les réservations, l’horloge, les compteurs et les événements lors d’une exception', () => {
  const state = setup();
  applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
  const before = exportSave(state);
  const nextId = state.nextId;
  state.nextId = () => {
    nextId();
    throw new Error('injection');
  };
  expect(() => applyGlobalAction(state, 'workforce-wait', { version: state.dungeon.version })).toThrow('injection');
  expect(exportSave(state)).toBe(before);
});

it('évite le double rendement à la fermeture et envoie la garde au raid', () => {
  const state = setup();
  state.buildings.set('workshop', 1);
  state.buildings.set('quarry', 1);
  const initial = dungeonMaterials(state);
  applyGlobalAction(state, 'workforce-schedule', {
    version: state.dungeon.version, slaveId: 'slave-1',
    shifts: [{ start: 480, end: 1080, activity: 'rest', priority: 1 }, { start: 1080, end: 1200, activity: 'guard', priority: 1 }],
  });
  resolveEndDay(state);
  expect(dungeonMaterials(state)).toBe(initial + state.dungeon.workforce!.produced);
  expect(state.activeRaid!.allies.some(a => a.id === 'slave-1')).toBe(true);
  const before = exportSave(state);
  expect(() => resolveEndDay(state)).toThrow();
  expect(exportSave(state)).toBe(before);
  expect(restoreSave(state, before).dungeon.workforce).toEqual(state.dungeon.workforce);
});

it('interrompt la fabrication et reprend au même point après restauration', () => {
  const state = setup();
  state.buildings.set('workshop', 1);
  addMaterials(state, 18);
  applyGlobalAction(state, 'workforce-craft', { recipeId: 'forge-rope', quantity: 1, version: state.dungeon.version });
  const wait = () => applyGlobalAction(state, 'workforce-wait', { version: state.dungeon.version });
  wait();
  const order = state.dungeon.workforce!.orders[0]!;
  const progress = order.progress;
  applyGlobalAction(state, 'workforce-order', { operation: 'pause', version: state.dungeon.version, orderId: order.id });
  wait();
  expect(order.progress).toBe(progress);
  const restored = restoreSave(state, exportSave(state));
  applyGlobalAction(restored, 'workforce-order', { operation: 'resume', version: restored.dungeon.version, orderId: order.id });
  applyGlobalAction(restored, 'workforce-wait', { version: restored.dungeon.version });
  expect(restored.craftingHistory).toHaveLength(1);
  expect(restored.dungeon.workforce!.orders[0]!.status).toBe('done');
});
