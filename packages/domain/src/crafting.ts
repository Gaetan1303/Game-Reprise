import type { InventoryState, ItemCategory, ItemStack } from './equipment.js';

/** Moteur de crafting déterministe : aucune dépendance au RNG ou à l'économie. */
export type CraftingStationId = 'workshop' | 'alchemy-lab' | 'workbench';
export type CraftingItemKind = 'material' | 'component' | 'consumable';

export interface CraftingItemDefinition {
  id: string;
  name: string;
  kind: CraftingItemKind;
  description: string;
  stackable: true;
  inventoryCategory: Extract<ItemCategory, 'material' | 'consumable'>;
  /** Sans cette propriété, aucun utilisateur n'est autorisé implicitement. */
  usableBy?: readonly ('hero' | 'resident')[];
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
  /** Faux par défaut dans les catalogues tant que le game design ne valide pas la recette. */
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

export function validateCraftingRecipe(recipe: CraftingRecipeDefinition): void {
  if (!recipe.id || !recipe.name) throw new Error('A crafting recipe requires an id and a name.');
  if (!Number.isSafeInteger(recipe.requiredStationLevel) || recipe.requiredStationLevel < 0) {
    throw new Error(`Invalid station level for recipe ${recipe.id}.`);
  }
  if (recipe.goldCost !== undefined && recipe.goldCost < 0n) throw new Error(`Invalid gold cost for ${recipe.id}.`);
  if (!recipe.output.itemId) throw new Error(`Missing output item for ${recipe.id}.`);
  assertPositiveInteger(recipe.output.quantity, `Output quantity for ${recipe.id}`);
  const seen = new Set<string>();
  for (const input of recipe.inputs) {
    if (!input.itemId || seen.has(input.itemId)) throw new Error(`Invalid or duplicate ingredient in ${recipe.id}.`);
    seen.add(input.itemId);
    assertPositiveInteger(input.quantity, `Ingredient quantity for ${recipe.id}/${input.itemId}`);
  }
}

export function quoteCrafting(
  inventory: Pick<InventoryState, 'stacks'>,
  recipe: CraftingRecipeDefinition,
  options: { stationLevel: number; goldAvailable: bigint },
): CraftingQuote {
  validateCraftingRecipe(recipe);
  const goldCost = recipe.goldCost ?? 0n;
  const missing = recipe.inputs.map((input) => ({
    itemId: input.itemId,
    quantity: Math.max(0, input.quantity - stackQuantity(inventory, input.itemId)),
  })).filter((input) => input.quantity > 0);
  let reason: string | null = null;
  if (!recipe.enabled) reason = 'Cette recette n’est pas encore validée.';
  else if (options.stationLevel < recipe.requiredStationLevel) reason = `Niveau ${recipe.requiredStationLevel} du poste requis.`;
  else if (missing.length) reason = 'Matériaux ou composants insuffisants.';
  else if (options.goldAvailable < goldCost) reason = 'Or insuffisant.';
  return { recipeId: recipe.id, available: reason === null, reason, missing, goldCost };
}

/**
 * Calcule une nouvelle réserve sans muter la source. L'API doit valider les
 * autres préconditions avant de publier ensemble inventaire et débit d'or.
 */
export function applyCraftingInventoryTransaction(
  inventory: InventoryState,
  recipe: CraftingRecipeDefinition,
): CraftingTransactionResult {
  validateCraftingRecipe(recipe);
  if (!recipe.enabled) throw new Error('Cette recette n’est pas encore validée.');
  const stacks = normalizeStacks(inventory.stacks);
  const current: InventoryState = { ...inventory, stacks };
  if (recipe.inputs.some((input) => stackQuantity(current, input.itemId) < input.quantity)) {
    throw new Error('Matériaux ou composants insuffisants.');
  }
  const quantities = new Map(stacks.map((stack) => [stack.definitionId, stack.quantity]));
  for (const input of recipe.inputs) {
    const remaining = (quantities.get(input.itemId) ?? 0) - input.quantity;
    if (remaining === 0) quantities.delete(input.itemId);
    else quantities.set(input.itemId, remaining);
  }
  const outputQuantity = (quantities.get(recipe.output.itemId) ?? 0) + recipe.output.quantity;
  if (!Number.isSafeInteger(outputQuantity)) throw new Error('Crafting output quantity overflow.');
  quantities.set(recipe.output.itemId, outputQuantity);
  return {
    inventory: { ...current, stacks: [...quantities].map(([definitionId, quantity]) => ({ definitionId, quantity })) },
    consumed: recipe.inputs.map((input) => ({ ...input })),
    produced: { ...recipe.output },
  };
}

/** Réserve dédiée au domaine, indépendante de l'inventaire d'instances du héros. */
export function createDomainInventory(ownerId = 'dungeon'): InventoryState {
  return {
    id: `${ownerId}-crafting-inventory`, ownerId, kind: 'domain', capacity: null,
    instances: [], stacks: [], access: 'manager', allowedCategories: ['material', 'consumable'],
  };
}
