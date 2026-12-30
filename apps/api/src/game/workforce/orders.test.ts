import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { applyGlobalAction } from '../commands/global.js';
import { applyRoomAction } from '../commands/rooms.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { consumeDayMinutes } from '../city/state.js';
import { syncWorkforce } from './clock.js';
import { dungeonMaterials, reservedRaw, addMaterials, materialsCap } from '../systems/materials.js';

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

it('réserve une fois, reprend le chantier après chargement et active le niveau à la fin', () => {
  const state = setup();
  const gold = state.dungeon.gold;
  const action = { buildingId: 'workshop', commandId: 'build-1' };
  applyGlobalAction(state, 'construct-building', action);
  applyGlobalAction(state, 'construct-building', action);
  expect(state.dungeon.gold).toBe(gold - 400n);
  expect(reservedRaw(state)).toBe(10);
  expect(state.buildings.get('workshop')).toBe(0);
  expect(() => applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' })).toThrow();
  consumeDayMinutes(state, 60);
  syncWorkforce(state);
  const copy = restoreSave(state, exportSave(state));
  expect(copy.dungeon.workforce!.orders[0]!.progress).toBeGreaterThan(0);
  expect(copy.buildings.get('workshop')).toBe(0);
  consumeDayMinutes(copy, 240);
  syncWorkforce(copy);
  expect(copy.buildings.get('workshop')).toBe(1);
  expect(reservedRaw(copy)).toBe(0);
  expect(copy.dungeon.gold).toBe(gold - 400n);
  expect(copy.dungeon.workforce!.orders[0]!.status).toBe('done');
});

it('libère la réservation dans les mêmes piles et conserve la capacité de stockage', () => {
  const state = setup();
  const gold = state.dungeon.gold;
  applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
  addMaterials(state, materialsCap(state));
  expect(dungeonMaterials(state) + reservedRaw(state)).toBe(materialsCap(state));
  const orderId = state.dungeon.workforce!.orders[0]!.id;
  applyGlobalAction(state, 'workforce-order', { operation: 'cancel', orderId, version: state.dungeon.version });
  expect(dungeonMaterials(state)).toBe(materialsCap(state));
  expect(state.dungeon.gold).toBe(gold);
  expect(() => applyGlobalAction(state, 'workforce-order', { operation: 'cancel', orderId, version: state.dungeon.version })).toThrow();
});

it('garde la chambre en attente et bloque les travaux sans personnel', () => {
  const state = setup();
  for (const slave of state.dungeon.slaves.values()) slave.job = 'maintenance';
  applyRoomAction(state, 'cell-2', 'build-room');
  consumeDayMinutes(state, 60);
  syncWorkforce(state);
  expect(state.dungeon.rooms.has('cell-2')).toBe(false);
  expect(state.dungeon.workforce!.orders[0]!.progress).toBe(0);
  state.dungeon.slaves.get('slave-1')!.job = 'idle';
  consumeDayMinutes(state, 300);
  syncWorkforce(state);
  expect(state.dungeon.rooms.has('cell-2')).toBe(true);
});

it('limite la maintenance aux pièges déclenchés et la facture une fois', () => {
  const state = setup();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-trap', { occupantId: 'snare' });
  const first = state.dungeon.rooms.get('floor-1')!.occupants[0]!;
  const second = state.dungeon.rooms.get('floor-2')!.occupants[0]!;
  if (first.kind !== 'trap' || second.kind !== 'trap') throw new Error('Piège manquant');
  first.lastTriggeredRaiderId = 'raid';
  second.lastTriggeredRaiderId = 'raid';
  applyRoomAction(state, 'floor-2', 'disarm-trap', { occupantId: second.id });
  const gold = state.dungeon.gold;
  consumeDayMinutes(state, 10);
  syncWorkforce(state);
  expect(first.lastTriggeredRaiderId).toBe('raid');
  consumeDayMinutes(state, 110);
  syncWorkforce(state);
  expect(first.lastTriggeredRaiderId).toBeNull();
  expect(second.armed).toBe(false);
  expect(state.dungeon.gold).toBe(gold - 5n);
});
