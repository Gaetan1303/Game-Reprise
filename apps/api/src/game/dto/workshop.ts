import { buildingQuote, craftQuote } from '../systems/workshop.js';
import type { GameState } from '../state/types.js';
import { BUILDING_DEFINITIONS, CRAFT_RECIPES } from '../../../../../packages/content/src/index.js';
import { buildingLevel } from '../systems/materials.js';
import type { DungeonAction } from '../../../../../packages/contracts/src/rooms.js';
import { CRAFTING_ITEM_DEFINITIONS, CRAFTING_RECIPE_DEFINITIONS } from '../../../../../packages/content/src/craftingCatalog.js';
import { scaledRecipeInputs, stackQuantity } from '../../../../../packages/domain/src/crafting.js';
import { domainCraftingQuote } from '../systems/crafting.js';
import { heritageMultiplier } from '../soul/heritages.js';
import { craftComments } from '../dialogue/heroTalk.js';

/** Nombre maximal de fabrications réalisables maintenant (stock, or) ; 0 si la recette est indisponible. */
function maxCraftableQuantity(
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

function buildingAction(
  state: GameState,
  building: (typeof BUILDING_DEFINITIONS)[number],
) {
  const { level, goldCost, materialCost, reason: disabledReason } = buildingQuote(state, building);
  const built = level > 0;
  const nextLevel = level + 1;
  const maxed = level >= building.maxLevel;
  return {
    id: built ? 'upgrade-building' : 'construct-building',
    label: maxed
      ? `Level ${level} · Max`
      : built
        ? `Upgrade to Level ${nextLevel} · ${goldCost} Gold + ${materialCost} Materials`
        : `Build · ${goldCost} Gold + ${materialCost} Materials`,
    enabled: disabledReason === '',
    ...(disabledReason === '' ? {} : { disabledReason }),
    payload: { buildingId: building.id },
  } as DungeonAction;
}

function buildingDto(state: GameState, building: (typeof BUILDING_DEFINITIONS)[number]) {
  const level = buildingLevel(state, building.id);
  return {
    id: building.id,
    title: building.title,
    description: building.description,
    image: building.image,
    level,
    maxLevel: building.maxLevel,
    built: level > 0,
    upkeep: BigInt(building.upkeepPerLevel * level).toString(),
    effects: building.effects,
    action: buildingAction(state, building),
  };
}

export function listBuildingDtos(state: GameState) {
  return BUILDING_DEFINITIONS.map((building) => buildingDto(state, building));
}

function craftRecipeDto(state: GameState, recipe: (typeof CRAFT_RECIPES)[number]) {
  const { goldCost, materialCost, reason: disabledReason } = craftQuote(state, recipe);
  return {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    image: recipe.image,
    itemId: recipe.itemId,
    goldCost: goldCost.toString(),
    materialCost,
    requiredWorkshopLevel: recipe.requiredWorkshopLevel,
    inStock: state.itemStock[recipe.itemId] ?? 0,
    action: {
      id: 'craft-item' as const,
      label: `Craft · ${goldCost} Gold + ${materialCost} Materials`,
      enabled: disabledReason === '',
      ...(disabledReason === '' ? {} : { disabledReason }),
      payload: { recipeId: recipe.id },
    },
  };
}

export function listCraftRecipeDtos(state: GameState) {
  return CRAFT_RECIPES.map((recipe) => craftRecipeDto(state, recipe));
}


/** DTO for the deterministic materials/components/consumables forge. */
export function listForgeDto(state: GameState) {
  const items = CRAFTING_ITEM_DEFINITIONS.map((item) => ({
    id: item.id,
    name: item.name,
    kind: item.kind,
    description: item.description,
    quantity: stackQuantity(state.domainInventory, item.id),
    usableBy: item.usableBy ?? [],
  }));
  const recipes = CRAFTING_RECIPE_DEFINITIONS.map((recipe) => {
    const quote = domainCraftingQuote(state, recipe);
    // Coût affiché = coût réellement débité (héritage Technomancien déjà appliqué).
    const scaledInputs = scaledRecipeInputs(recipe, heritageMultiplier(state, 'crafting-material-cost'));
    return {
      id: recipe.id,
      name: recipe.name,
      description: recipe.description,
      station: recipe.station,
      requiredStationLevel: recipe.requiredStationLevel,
      inputs: scaledInputs.map((part) => ({ ...part, itemName: CRAFTING_ITEM_DEFINITIONS.find((item) => item.id === part.itemId)?.name ?? part.itemId })),
      output: { ...recipe.output, itemName: CRAFTING_ITEM_DEFINITIONS.find((item) => item.id === recipe.output.itemId)?.name ?? recipe.output.itemId },
      goldCost: quote.goldCost.toString(),
      enabled: recipe.enabled,
      available: quote.available,
      reason: quote.reason,
      missing: quote.missing,
      /** Autorité serveur pour le bouton MAX : 0 si la recette est indisponible. */
      maxQuantity: maxCraftableQuantity(state, scaledInputs, quote),
      action: {
        id: 'craft-domain-item' as const,
        label: `Fabriquer · ${quote.goldCost} or`,
        enabled: quote.available,
        ...(quote.reason ? { disabledReason: quote.reason } : {}),
        payload: { recipeId: recipe.id },
      } as DungeonAction,
    };
  });
  const comments = craftComments(state);
  const history = state.craftingHistory.map((entry, index) => ({ entry, comment: comments[index] ?? null })).reverse().map(({ entry, comment }) => ({
    comment,
    id: entry.id,
    day: entry.day,
    recipeId: entry.recipeId,
    outputItemId: entry.outputItemId,
    outputName: CRAFTING_ITEM_DEFINITIONS.find((item) => item.id === entry.outputItemId)?.name ?? entry.outputItemId,
    outputQuantity: entry.outputQuantity,
    goldCost: entry.goldCost.toString(),
  }));
  return { items, recipes, history, latestComment: history[0]?.comment ?? null };
}
