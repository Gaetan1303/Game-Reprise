import { pending } from '../workforce/orders.js';
import type { BUILDING_DEFINITIONS, CRAFT_RECIPES } from '../../../../../packages/content/src/index.js';
import type { GameState } from '../state/types.js';
import { buildingLevel, craftGoldCost, dungeonMaterials } from './materials.js';
import { heritageMaterialCost } from '../soul/heritages.js';

type WorkshopState = Pick<GameState, 'buildings' | 'dungeon' | 'activeRaid' | 'setupComplete' | 'itemStock' | 'player' | 'domainInventory'>;

function spendingError(state: WorkshopState, gold: bigint, materials: number) {
  if (state.dungeon.gold < gold) return 'Not enough Gold.';
  if (dungeonMaterials(state) < materials) return 'Not enough Materials.';
  return '';
}

function managementError(state: WorkshopState) {
  if (state.activeRaid && !state.activeRaid.complete) return 'Finish the active raid before using other dungeon actions.';
  if (!state.setupComplete) return 'Choose your starting trap and monster first.';
  return '';
}

export function buildingQuote(state: WorkshopState, building: (typeof BUILDING_DEFINITIONS)[number]) {
  const level = buildingLevel(state, building.id);
  const goldCost = BigInt(building.goldCost[level] ?? 0);
  const materialCost = building.materialCost[level] ?? 0;
  const reason = managementError(state) || (pending(state, building.id) ? 'Chantier déjà réservé.' : level >= building.maxLevel
    ? 'This building is already at its maximum level.'
    : building.id !== 'workshop' && buildingLevel(state, 'workshop') < 1
      ? 'Build the Workshop first — it anchors the rest of the dungeon.'
      : spendingError(state, goldCost, materialCost));
  return { level, goldCost, materialCost, reason };
}

/**
 * Coût en matériaux d'une fabrication d'atelier, réduit par l'héritage
 * Technomancien (−15 %). La construction des bâtiments n'est pas concernée.
 */
export function workshopCraftMaterialCost(state: WorkshopState, recipe: (typeof CRAFT_RECIPES)[number]): number {
  return heritageMaterialCost(state, recipe.materialCost);
}

export function craftQuote(state: WorkshopState, recipe: (typeof CRAFT_RECIPES)[number]) {
  const goldCost = craftGoldCost(state, recipe);
  const materialCost = workshopCraftMaterialCost(state, recipe);
  const reason = managementError(state) || (buildingLevel(state, 'workshop') < recipe.requiredWorkshopLevel
    ? `Requires Workshop level ${recipe.requiredWorkshopLevel}.`
    : !Number.isSafeInteger((state.itemStock[recipe.itemId] ?? 0) + 1)
      ? 'Item stock is full.'
      : spendingError(state, goldCost, materialCost));
  return { goldCost, materialCost, reason };
}
