import type { GameState } from '../state/types.js';
import { stackQuantity } from '../../../../../packages/domain/src/crafting.js';
import type { ItemStack } from '../../../../../packages/domain/src/equipment.js';
import { MATERIAL_DEFINITIONS } from '../../../../../packages/content/src/index.js';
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

/** Les 9 matériaux bruts nommés de la réserve du domaine (source de vérité du stock générique). */
export const RAW_MATERIAL_IDS: readonly string[] = MATERIAL_DEFINITIONS.map((definition) => definition.id);

// Seuls les crédits font avancer la rotation.
function distributeRawMaterials(stacks: ItemStack[], amount: number, start: number): void {
  for (let offset = 0; offset < amount; offset += 1) {
    const itemId = RAW_MATERIAL_IDS[(start + offset) % RAW_MATERIAL_IDS.length]!;
    const stack = stacks.find((entry) => entry.definitionId === itemId);
    if (stack) stack.quantity += 1;
    else stacks.push({ definitionId: itemId, quantity: 1 });
  }
}

export function reservedRaw(state: Pick<GameState, 'dungeon'>) {
  return state.dungeon.workforce?.orders.reduce((sum, order) => {
    if (order.status === 'cancelled' || order.status === 'done') return sum;
    const raw = order.inputs.filter(p => RAW_MATERIAL_IDS.includes(p.itemId)).reduce((n, p) => n + p.quantity, 0);
    return sum + raw * (order.quantity - order.produced);
  }, 0) ?? 0;
}

/** Total des matériaux bruts nommés de la réserve du domaine. */
export function rawMaterialsTotal(state: Pick<GameState, 'domainInventory'>): number {
  return RAW_MATERIAL_IDS.reduce((total, id) => total + stackQuantity(state.domainInventory, id), 0);
}

export function dungeonMaterials(state: Pick<GameState, 'domainInventory'>): number {
  return rawMaterialsTotal(state);
}

/**
 * Crédite des matériaux génériques sous forme de matériaux nommés (réserve unique).
 * Retourne la quantité effectivement créditée, plafonnée par l'entrepôt.
 */
export function addMaterials(
  state: Pick<GameState, 'dungeon' | 'buildings' | 'player' | 'domainInventory' | 'materialCursor'>,
  amount: number,
): number {
  const credited = Math.max(0, Math.min(amount, materialsCap(state) - rawMaterialsTotal(state) - reservedRaw(state)));
  if (credited > 0) {
    distributeRawMaterials(state.domainInventory.stacks, credited, state.materialCursor);
    state.materialCursor = (state.materialCursor + credited) % RAW_MATERIAL_IDS.length;
    state.dungeon.materials = rawMaterialsTotal(state);
  }
  return credited;
}

/** Débite le stock générique dans les matériaux nommés (plus gros stacks d'abord). */
export function spendMaterials(
  state: Pick<GameState, 'dungeon' | 'domainInventory'>,
  amount: number,
): void {
  if (rawMaterialsTotal(state) < amount) {
    throw new Error('Not enough Materials.');
  }
  let remaining = amount;
  const consumable = [...state.domainInventory.stacks]
    .filter((stack) => RAW_MATERIAL_IDS.includes(stack.definitionId))
    .sort((left, right) => right.quantity - left.quantity);
  for (const stack of consumable) {
    if (remaining <= 0) break;
    const taken = Math.min(stack.quantity, remaining);
    stack.quantity -= taken;
    remaining -= taken;
  }
  state.domainInventory.stacks = state.domainInventory.stacks.filter((stack) => stack.quantity > 0);
  state.dungeon.materials = rawMaterialsTotal(state);
}

/** Remise or des recettes : -5% par niveau d'atelier (max -15%). */
export function craftGoldCost(state: Pick<GameState, 'buildings'>, recipe: { goldCost: number }): bigint {
  const discount = buildingLevel(state, 'workshop') * 5;
  return BigInt(Math.max(1, Math.round((recipe.goldCost * (100 - discount)) / 100)));
}
