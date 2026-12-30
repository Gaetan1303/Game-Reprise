import type { InventoryState, ItemStack } from './equipment.js';

/** First-lot crafting is deterministic and uses the existing Workshop building. */
export type CraftingStationId = 'workshop';
export type CraftingItemKind = 'material' | 'component' | 'consumable' | 'trap';
/** Nombre maximal d’entrées du journal de fabrication. */
export const CRAFTING_HISTORY_LIMIT = 30;

export type CraftingUser = 'hero' | 'resident';

export interface CraftingItemDefinition {
  id: string;
  name: string;
  kind: CraftingItemKind;
  description: string;
  stackable: true;
  /** Components share the material storage category, but keep their own game-design kind. */
  inventoryCategory: 'material' | 'consumable';
  /** Required for consumables; omitted for raw materials and components. */
  usableBy?: readonly CraftingUser[];
}

export interface CraftingIngredient { itemId: string; quantity: number; }

export interface CraftingRecipeDefinition {
  id: string;
  name: string;
  description: string;
  station: CraftingStationId;
  requiredStationLevel: number;
  inputs: readonly CraftingIngredient[];
  output: CraftingIngredient;
  goldCost?: bigint;
  /** False until recipe inputs, outputs, quantities and costs are approved. */
  enabled: boolean;
}

export interface CraftingQuote {
  recipeId: string;
  available: boolean;
  reason: string | null;
  missing: CraftingIngredient[];
  goldCost: bigint;
}

export interface CraftingTransactionResult {
  inventory: InventoryState;
  consumed: CraftingIngredient[];
  produced: CraftingIngredient;
}

export interface CraftingHistoryEntry {
  id: string;
  day: number;
  recipeId: string;
  outputItemId: string;
  outputQuantity: number;
  consumed: CraftingIngredient[];
  goldCost: bigint;
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${label} must be a positive safe integer.`);
}

function normalizeStacks(stacks: readonly ItemStack[]): ItemStack[] {
  const quantities = new Map<string, number>();
  for (const stack of stacks) {
    if (!stack || typeof stack.definitionId !== 'string' || !stack.definitionId) throw new Error('Invalid inventory stack.');
    assertPositiveInteger(stack.quantity, `Quantity for ${stack.definitionId}`);
    const total = (quantities.get(stack.definitionId) ?? 0) + stack.quantity;
    if (!Number.isSafeInteger(total)) throw new Error(`Inventory quantity overflow for ${stack.definitionId}.`);
    quantities.set(stack.definitionId, total);
  }
  return [...quantities].map(([definitionId, quantity]) => ({ definitionId, quantity }));
}

export function stackQuantity(inventory: Pick<InventoryState, 'stacks'>, itemId: string): number {
  return inventory.stacks.filter((stack) => stack.definitionId === itemId)
    .reduce((total, stack) => total + stack.quantity, 0);
}

/** Pure transaction: consumes `quantity` units of `itemId`; the caller commits the returned inventory. */
export function applyCraftingConsumption(
  inventory: InventoryState,
  itemId: string,
  quantity: number,
): InventoryState {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('Invalid consumption quantity.');
  const stacks = normalizeStacks(inventory.stacks);
  const total = stackQuantity({ ...inventory, stacks }, itemId);
  if (total < quantity) throw new Error('Matériaux ou composants insuffisants.');
  const quantities = new Map(stacks.map((stack) => [stack.definitionId, stack.quantity]));
  const remaining = total - quantity;
  if (remaining === 0) quantities.delete(itemId);
  else quantities.set(itemId, remaining);
  return { ...inventory, stacks: [...quantities].map(([definitionId, count]) => ({ definitionId, quantity: count })) };
}

export function validateCraftingItem(item: CraftingItemDefinition): void {
  if (!item.id || !item.name || !item.description || item.stackable !== true) throw new Error('Invalid crafting item definition.');
  if (item.kind === 'consumable') {
    if (item.inventoryCategory !== 'consumable' || !Array.isArray(item.usableBy) || item.usableBy.length === 0 ||
      item.usableBy.some((user) => user !== 'hero' && user !== 'resident') || new Set(item.usableBy).size !== item.usableBy.length) {
      throw new Error(`Consumable ${item.id} must declare valid, unique users.`);
    }
  } else if (item.inventoryCategory !== 'material' || item.usableBy !== undefined) {
    throw new Error(`Material or component ${item.id} has an invalid inventory category or usage rule.`);
  }
}

export function validateCraftingRecipe(recipe: CraftingRecipeDefinition): void {
  if (!recipe.id || !recipe.name || !recipe.description || recipe.station !== 'workshop') throw new Error('Invalid crafting recipe definition.');
  if (!Number.isSafeInteger(recipe.requiredStationLevel) || recipe.requiredStationLevel < 1) {
    throw new Error(`Invalid station level for recipe ${recipe.id}.`);
  }
  if (recipe.goldCost !== undefined && recipe.goldCost < 0n) throw new Error(`Invalid gold cost for ${recipe.id}.`);
  if (!recipe.output.itemId) throw new Error(`Missing output item for ${recipe.id}.`);
  assertPositiveInteger(recipe.output.quantity, `Output quantity for ${recipe.id}`);
  if (!Array.isArray(recipe.inputs) || recipe.inputs.length === 0) throw new Error(`Recipe ${recipe.id} must have at least one input.`);
  const seen = new Set<string>();
  for (const input of recipe.inputs) {
    if (!input.itemId || seen.has(input.itemId)) throw new Error(`Invalid or duplicate ingredient in ${recipe.id}.`);
    seen.add(input.itemId);
    assertPositiveInteger(input.quantity, `Ingredient quantity for ${recipe.id}/${input.itemId}`);
  }
}

/**
 * Coût en matériaux d'une recette, réduit par un multiplicateur d'héritage
 * (Technomancien −15 %). Chaque ingrédient reste payé au moins 1 unité.
 */
export function scaledRecipeInputs(
  recipe: Pick<CraftingRecipeDefinition, 'id' | 'inputs'>,
  materialCostMultiplier: number,
): CraftingRecipeDefinition['inputs'] {
  if (materialCostMultiplier >= 1) return recipe.inputs;
  return recipe.inputs.map((input) => ({
    ...input,
    quantity: Math.max(1, Math.floor(input.quantity * materialCostMultiplier)),
  }));
}

export function quoteCrafting(
  inventory: Pick<InventoryState, 'stacks'>,
  recipe: CraftingRecipeDefinition,
  options: { stationLevel: number; goldAvailable: bigint; materialCostMultiplier?: number },
): CraftingQuote {
  validateCraftingRecipe(recipe);
  const inputs = scaledRecipeInputs(recipe, options.materialCostMultiplier ?? 1);
  const goldCost = recipe.goldCost ?? 0n;
  const missing = inputs.map((input) => ({
    itemId: input.itemId,
    quantity: Math.max(0, input.quantity - stackQuantity(inventory, input.itemId)),
  })).filter((input) => input.quantity > 0);
  let reason: string | null = null;
  if (!recipe.enabled) reason = 'Cette recette n’est pas encore validée.';
  else if (options.stationLevel < recipe.requiredStationLevel) reason = `Niveau ${recipe.requiredStationLevel} de l’atelier requis.`;
  else if (missing.length) reason = 'Matériaux ou composants insuffisants.';
  else if (options.goldAvailable < goldCost) reason = 'Or insuffisant.';
  return { recipeId: recipe.id, available: reason === null, reason, missing, goldCost };
}

/** Pure transaction: the caller commits this inventory and the gold ledger together. */
export function applyCraftingInventoryTransaction(
  inventory: InventoryState,
  recipe: CraftingRecipeDefinition,
  options: { materialCostMultiplier?: number } = {},
): CraftingTransactionResult {
  validateCraftingRecipe(recipe);
  if (!recipe.enabled) throw new Error('Cette recette n’est pas encore validée.');
  const inputs = scaledRecipeInputs(recipe, options.materialCostMultiplier ?? 1);
  const stacks = normalizeStacks(inventory.stacks);
  const current: InventoryState = { ...inventory, stacks };
  if (inputs.some((input) => stackQuantity(current, input.itemId) < input.quantity)) {
    throw new Error('Matériaux ou composants insuffisants.');
  }
  const quantities = new Map(stacks.map((stack) => [stack.definitionId, stack.quantity]));
  for (const input of inputs) {
    const remaining = (quantities.get(input.itemId) ?? 0) - input.quantity;
    if (remaining === 0) quantities.delete(input.itemId);
    else quantities.set(input.itemId, remaining);
  }
  return {
    inventory: applyCraftingOutput({ ...current, stacks: [...quantities].map(([definitionId, quantity]) => ({ definitionId, quantity })) }, recipe.output),
    consumed: inputs.map((input) => ({ ...input })),
    produced: { ...recipe.output },
  };
}

/** Crédite une sortie après consommation immédiate ou réservation préalable. */
export function applyCraftingOutput(inventory: InventoryState, output: CraftingIngredient): InventoryState {
  assertPositiveInteger(output.quantity, 'Crafting output');
  const quantities = new Map(normalizeStacks(inventory.stacks).map(stack => [stack.definitionId, stack.quantity]));
  const outputQuantity = (quantities.get(output.itemId) ?? 0) + output.quantity;
  if (!Number.isSafeInteger(outputQuantity)) throw new Error('Crafting output quantity overflow.');
  quantities.set(output.itemId, outputQuantity);
  return { ...inventory, stacks: [...quantities].map(([definitionId, quantity]) => ({ definitionId, quantity })) };
}

/** Dedicated domain reserve; it never aliases the hero inventory or legacy resident itemStock. */
export function createDomainInventory(ownerId = 'dungeon'): InventoryState {
  return {
    id: `${ownerId}-crafting-inventory`, ownerId, kind: 'domain', capacity: null,
    instances: [], stacks: [], access: 'manager', allowedCategories: ['material', 'consumable'],
  };
}

/** Item-level permission check shared by hero and resident consumption flows. */
export function canUseCraftingConsumable(item: CraftingItemDefinition, user: CraftingUser): boolean {
  return item.kind === 'consumable' && item.usableBy?.includes(user) === true;
}
