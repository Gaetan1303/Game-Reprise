import { quoteCrafting, stackQuantity, type CraftingRecipeDefinition } from '../../../../../packages/domain/src/crafting.js';
import type { GameState } from '../state/types.js';
import { buildingLevel } from './materials.js';
import { heritageMultiplier } from '../soul/heritages.js';

/** Nombre maximal de fabrications réalisables maintenant (stock échelonné, or) ; 0 si indisponible. */
export function maxCraftableQuantity(
  state: GameState,
  scaledInputs: readonly { itemId: string; quantity: number }[],
  quote: { available: boolean; goldCost: bigint },
): number {
  if (!quote.available) return 0;
  let max = Infinity;
  for (const input of scaledInputs) {
    const stock = stackQuantity(state.domainInventory, input.itemId);
    max = Math.min(max, Math.floor(stock / input.quantity));
  }
  if (quote.goldCost > 0n) {
    max = Math.min(max, Number(state.dungeon.gold / quote.goldCost));
  }
  return Math.max(0, Math.min(max, Number.MAX_SAFE_INTEGER));
}

export function domainCraftingQuote(state: GameState, recipe: CraftingRecipeDefinition, resident = false) {
  const quote = quoteCrafting(state.domainInventory, recipe, {
    stationLevel: buildingLevel(state, recipe.station),
    goldAvailable: state.dungeon.gold,
    // Héritage Technomancien : −15 % au coût en matériaux de fabrication.
    materialCostMultiplier: resident ? 1 : heritageMultiplier(state, 'crafting-material-cost'),
  });
  const reason = state.activeRaid !== null && !state.activeRaid.complete
    ? 'Terminez le raid en cours avant d’utiliser la forge.'
    : !state.setupComplete
      ? 'Terminez la préparation initiale du domaine avant d’utiliser la forge.'
      : quote.reason;
  return { ...quote, available: reason === null, reason };
}
