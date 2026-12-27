import { CRAFTING_HISTORY_LIMIT, applyCraftingInventoryTransaction } from '../../../../../packages/domain/src/crafting.js';
import { craftingRecipeFor } from '../../../../../packages/content/src/craftingCatalog.js';
import type { GameState } from '../state/types.js';
import { domainCraftingQuote } from '../systems/crafting.js';
import { requireString } from './validation.js';
import { heritageMultiplier } from '../soul/heritages.js';

export function craftDomainItemCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const recipeId = requireString(payload.recipeId, 'Une recette de forge est requise.');
  const recipe = craftingRecipeFor(recipeId);
  if (recipe === undefined) throw new Error('Cette recette de forge n’existe pas.');

  const quote = domainCraftingQuote(state, recipe);
  if (!quote.available) throw new Error(quote.reason ?? 'Fabrication indisponible.');

  // Prepare every potentially failing inventory operation before touching the ledger.
  // Héritage Technomancien : −15 % au coût en matériaux de fabrication.
  const transaction = applyCraftingInventoryTransaction(state.domainInventory, recipe, {
    materialCostMultiplier: heritageMultiplier(state, 'crafting-material-cost'),
  });
  if (quote.goldCost > 0n) {
    state.services.ledger.apply(state.dungeon, -quote.goldCost, `craft-domain:${recipe.id}`);
  }
  state.domainInventory = transaction.inventory;
  state.craftingHistory = [
    ...state.craftingHistory,
    {
      id: `craft-${state.nextId()}`,
      day: state.day,
      recipeId: recipe.id,
      outputItemId: transaction.produced.itemId,
      outputQuantity: transaction.produced.quantity,
      consumed: transaction.consumed,
      goldCost: quote.goldCost,
    },
  ].slice(-CRAFTING_HISTORY_LIMIT);
}
