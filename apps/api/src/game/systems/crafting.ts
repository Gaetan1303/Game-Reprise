import { quoteCrafting, type CraftingRecipeDefinition } from '../../../../../packages/domain/src/crafting.js';
import type { GameState } from '../state/types.js';
import { buildingLevel } from './materials.js';
import { heritageMultiplier } from '../soul/heritages.js';

export function domainCraftingQuote(state: GameState, recipe: CraftingRecipeDefinition) {
  const quote = quoteCrafting(state.domainInventory, recipe, {
    stationLevel: buildingLevel(state, recipe.station),
    goldAvailable: state.dungeon.gold,
    // Héritage Technomancien : −15 % au coût en matériaux de fabrication.
    materialCostMultiplier: heritageMultiplier(state, 'crafting-material-cost'),
  });
  const reason = state.activeRaid !== null && !state.activeRaid.complete
    ? 'Terminez le raid en cours avant d’utiliser la forge.'
    : !state.setupComplete
      ? 'Terminez la préparation initiale du domaine avant d’utiliser la forge.'
      : quote.reason;
  return { ...quote, available: reason === null, reason };
}
