import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { applyGlobalAction } from '../commands/global.js';
import { consumeDayMinutes } from '../city/state.js';
import { syncWorkforce } from './clock.js';
import { restoreSave, exportSave } from '../persistence/save.js';
import { stackQuantity } from '../../../../../packages/domain/src/crafting.js';
import { addMaterials, reservedRaw } from '../systems/materials.js';

function setup() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  state.buildings.set('workshop', 1);
  addMaterials(state, 90);
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

it('fabrique deux unités identiques au craft manuel, sans rejouer les débits', () => {
  const state = setup();
  const manual = restoreSave(state, exportSave(state));
  const order = { recipeId: 'forge-iron-ingot', quantity: 2, version: state.dungeon.version, commandId: 'lot-1' };
  applyGlobalAction(manual, 'craft-domain-item', order);
  applyGlobalAction(state, 'workforce-craft', order);
  applyGlobalAction(state, 'workforce-craft', order);
  expect(reservedRaw(state)).toBe(8);
  expect(stackQuantity(state.domainInventory, 'iron-ingot')).toBe(0);
  consumeDayMinutes(state, 120);
  syncWorkforce(state);
  expect(stackQuantity(state.domainInventory, 'iron-ingot')).toBe(1);
  const resumed = restoreSave(state, exportSave(state));
  consumeDayMinutes(resumed, 120);
  syncWorkforce(resumed);
  expect(reservedRaw(resumed)).toBe(0);
  expect(stackQuantity(resumed.domainInventory, 'iron-ingot')).toBe(2);
  expect(resumed.dungeon.gold).toBe(manual.dungeon.gold);
  expect(resumed.craftingHistory).toHaveLength(2);
  expect(resumed.craftingHistory[1]!.consumed).toEqual(manual.craftingHistory[1]!.consumed);
});

it('refuse la concurrence sur les ingrédients et rembourse uniquement le reliquat', () => {
  const state = setup();
  const initial = state.dungeon.gold;
  applyGlobalAction(state, 'workforce-craft', { recipeId: 'forge-iron-ingot', quantity: 3, version: state.dungeon.version });
  const before = exportSave(state);
  expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot', quantity: 3 })).toThrow();
  expect(exportSave(state)).toBe(before);
  consumeDayMinutes(state, 120);
  syncWorkforce(state);
  const orderId = state.dungeon.workforce!.orders[0]!.id;
  applyGlobalAction(state, 'workforce-order', { operation: 'cancel', orderId, version: state.dungeon.version });
  expect(state.dungeon.gold).toBe(initial - 10n);
  expect(reservedRaw(state)).toBe(0);
  expect(stackQuantity(state.domainInventory, 'iron-ingot')).toBe(1);
});
