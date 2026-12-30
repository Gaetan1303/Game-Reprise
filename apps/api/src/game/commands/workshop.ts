import { construct } from '../workforce/orders.js';
import { buildingQuote, craftQuote } from '../systems/workshop.js';
import type { GameState } from '../state/types.js';
import { buildingFor, craftRecipeFor } from '../../../../../packages/content/src/index.js';
import { spendMaterials } from '../systems/materials.js';
import { assertBuildingTransition } from '../systems/buildingSystem.js';
import { requireString } from './validation.js';

export function constructBuildingCommand(state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const buildingId = requireString(payload.buildingId, 'A building id is required.');
  const building = buildingFor(buildingId);
  if (building === undefined) {
    throw new Error('Unknown building.');
  }
  const { level, goldCost, materialCost, reason } = buildingQuote(state, building);
  if (actionId !== 'construct-building' && actionId !== 'upgrade-building') throw new Error('Unknown building action.');
  assertBuildingTransition(actionId, level, building.maxLevel);
  if (reason) throw new Error(reason);
  if (state.dungeon.workforce) return construct(state, 'building', buildingId, level, goldCost, materialCost);
  state.services.ledger.apply(state.dungeon, -goldCost, `${actionId}:${buildingId}:level-${level + 1}`);
  spendMaterials(state, materialCost);
  state.buildings.set(buildingId, level + 1);
}

export function craftItemCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const recipeId = requireString(payload.recipeId, 'A recipe id is required.');
  const recipe = craftRecipeFor(recipeId);
  if (recipe === undefined) {
    throw new Error('Unknown recipe.');
  }
  const { goldCost, materialCost, reason } = craftQuote(state, recipe);
  if (reason) throw new Error(reason);
  state.services.ledger.apply(state.dungeon, -goldCost, `craft:${recipe.itemId}`);
  spendMaterials(state, materialCost);
  state.itemStock[recipe.itemId] = (state.itemStock[recipe.itemId] ?? 0) + 1;
}
