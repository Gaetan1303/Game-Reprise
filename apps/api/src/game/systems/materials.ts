import type { GameState } from '../state/types.js';
import { heroMaterialsCapacityPercent } from './hero.js';

// --- Bâtiments, matériaux et atelier (boucles de gestion) ---

export const BASE_MATERIALS_CAP = 120;

export const STOREROOM_CAP_PER_LEVEL = 80;

export const STOREROOM_UPKEEP_DISCOUNT_PER_LEVEL = 4;

export const GUARD_POST_RAIDER_HP_REDUCTION_PER_LEVEL = 4;

export const BATHHOUSE_FATIGUE_RECOVERY_PER_LEVEL = 5;

export const GATHER_MATERIALS_AMOUNT = 3;

export function buildingLevel(state: Pick<GameState, 'buildings'>, buildingId: string): number {
  return state.buildings.get(buildingId) ?? 0;
}

export function materialsCap(state: Pick<GameState, 'buildings' | 'player'>): number {
  const base = BASE_MATERIALS_CAP + buildingLevel(state, 'storeroom') * STOREROOM_CAP_PER_LEVEL;
  return Math.round(base * (1 + heroMaterialsCapacityPercent(state) / 100));
}

export function dungeonMaterials(state: Pick<GameState, 'dungeon'>): number {
  return Math.max(0, state.dungeon.materials ?? 0);
}

export function addMaterials(
  state: Pick<GameState, 'dungeon' | 'buildings' | 'player'>,
  amount: number,
): void {
  state.dungeon.materials = Math.min(materialsCap(state), dungeonMaterials(state) + amount);
}

export function spendMaterials(state: Pick<GameState, 'dungeon'>, amount: number): void {
  if (dungeonMaterials(state) < amount) {
    throw new Error('Not enough Materials.');
  }
  state.dungeon.materials = dungeonMaterials(state) - amount;
}

/** Remise or des recettes : -5% par niveau d'atelier (max -15%). */
export function craftGoldCost(state: Pick<GameState, 'buildings'>, recipe: { goldCost: number }): bigint {
  const discount = buildingLevel(state, 'workshop') * 5;
  return BigInt(Math.max(1, Math.round((recipe.goldCost * (100 - discount)) / 100)));
}
