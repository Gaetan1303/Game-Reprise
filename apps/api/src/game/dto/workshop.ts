import { buildingQuote, craftQuote } from '../systems/workshop.js';
import type { GameState } from '../state/types.js';
import { BUILDING_DEFINITIONS, CRAFT_RECIPES } from '../../../../../packages/content/src/index.js';
import { buildingLevel } from '../systems/materials.js';
import type { DungeonAction } from '../../../../../packages/contracts/src/rooms.js';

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
  const { goldCost, reason: disabledReason } = craftQuote(state, recipe);
  return {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    image: recipe.image,
    itemId: recipe.itemId,
    goldCost: goldCost.toString(),
    materialCost: recipe.materialCost,
    requiredWorkshopLevel: recipe.requiredWorkshopLevel,
    inStock: state.itemStock[recipe.itemId] ?? 0,
    action: {
      id: 'craft-item' as const,
      label: `Craft · ${goldCost} Gold + ${recipe.materialCost} Materials`,
      enabled: disabledReason === '',
      ...(disabledReason === '' ? {} : { disabledReason }),
      payload: { recipeId: recipe.id },
    },
  };
}

export function listCraftRecipeDtos(state: GameState) {
  return CRAFT_RECIPES.map((recipe) => craftRecipeDto(state, recipe));
}
