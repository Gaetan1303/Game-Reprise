import type { GameState } from '../state/types.js';
import type { Order } from '../../../../../packages/domain/src/workforce.js';
import { craftingRecipeFor } from '../../../../../packages/content/src/craftingCatalog.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import { applyCraftingConsumption, applyCraftingOutput, CRAFTING_HISTORY_LIMIT } from '../../../../../packages/domain/src/crafting.js';
import { domainCraftingQuote, maxCraftableQuantity } from '../systems/crafting.js';
import { dungeonMaterials } from '../systems/materials.js';
import type { reserve } from './orders.js';

export function queueCraft(state: GameState, payload: Readonly<Record<string, unknown>>, hold: typeof reserve) {
  const recipe = craftingRecipeFor(String(payload.recipeId));
  if (!recipe) throw new Error('Recette inconnue.');
  const quantity = payload.quantity;
  const quote = domainCraftingQuote(state, recipe, true);
  if (!quote.available) throw new Error(quote.reason ?? 'Recette indisponible.');
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > maxCraftableQuantity(state, recipe.inputs, quote)) throw new Error('Quantité indisponible.');
  let inventory = state.domainInventory;
  for (const input of recipe.inputs) inventory = applyCraftingConsumption(inventory, input.itemId, input.quantity * quantity);
  state.domainInventory = inventory;
  state.dungeon.materials = dungeonMaterials(state);
  hold(state, {
    kind: 'craft', target: recipe.id, level: recipe.requiredStationLevel, gold: quote.goldCost * BigInt(quantity),
    inputs: recipe.inputs.map(part => ({ ...part })), quantity, priority: tuning.orderPriority,
    job: recipe.id.startsWith('alchemy-') ? 'alchemist' : 'artisan',
    work: tuning.workUnit * tuning.craftHours,
  });
}

export function completeUnit(state: GameState, order: Order) {
  const recipe = craftingRecipeFor(order.target)!;
  state.domainInventory = applyCraftingOutput(state.domainInventory, recipe.output);
  state.craftingHistory.push({
    id: 'craft-' + state.nextId(), day: state.day, recipeId: recipe.id,
    outputItemId: recipe.output.itemId, outputQuantity: recipe.output.quantity,
    consumed: order.inputs.map(part => ({ ...part })), goldCost: order.gold / BigInt(order.quantity),
  });
  state.craftingHistory = state.craftingHistory.slice(-CRAFTING_HISTORY_LIMIT);
}
