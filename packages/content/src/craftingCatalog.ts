import {
  validateCraftingItem,
  validateCraftingRecipe,
  type CraftingItemDefinition,
  type CraftingRecipeDefinition,
} from '../../domain/src/crafting.js';
import { MATERIAL_DEFINITIONS } from './materials.js';
import { COMPONENT_DEFINITIONS } from './components.js';
import { CONSUMABLE_DEFINITIONS } from './consumables.js';
import { traps } from './traps.js';

/**
 * First-lot catalogues intentionally start empty: the game-design values in the
 * Helliyard HTML are mock data, not approved costs or production rules.
 */
export const CRAFTING_ITEM_DEFINITIONS: readonly CraftingItemDefinition[] = [
  ...MATERIAL_DEFINITIONS,
  ...COMPONENT_DEFINITIONS,
  ...CONSUMABLE_DEFINITIONS,
  ...traps.map(trap => ({ id: `trap:${trap.id}`, name: trap.title, kind: 'trap' as const,
    description: `Piège de la famille ${trap.family}.`, stackable: true as const,
    inventoryCategory: 'material' as const })),
];
export const CRAFTING_RECIPE_DEFINITIONS: readonly CraftingRecipeDefinition[] = [];

export function craftingItemFor(id: string): CraftingItemDefinition | undefined {
  return CRAFTING_ITEM_DEFINITIONS.find((item) => item.id === id);
}

export function craftingRecipeFor(id: string): CraftingRecipeDefinition | undefined {
  return CRAFTING_RECIPE_DEFINITIONS.find((recipe) => recipe.id === id);
}

export function validateCraftingCatalog(): void {
  const itemIds = new Set<string>();
  for (const item of CRAFTING_ITEM_DEFINITIONS) {
    validateCraftingItem(item);
    if (itemIds.has(item.id)) throw new Error(`Duplicate crafting item id: ${item.id}`);
    itemIds.add(item.id);
  }
  const recipeIds = new Set<string>();
  for (const recipe of CRAFTING_RECIPE_DEFINITIONS) {
    validateCraftingRecipe(recipe);
    if (recipeIds.has(recipe.id)) throw new Error(`Duplicate crafting recipe id: ${recipe.id}`);
    recipeIds.add(recipe.id);
    if (!itemIds.has(recipe.output.itemId)) throw new Error(`Unknown recipe output ${recipe.output.itemId}.`);
    for (const input of recipe.inputs) if (!itemIds.has(input.itemId)) throw new Error(`Unknown recipe input ${input.itemId}.`);
  }
}

// Fail fast when future content adds duplicate ids or dangling recipe references.
validateCraftingCatalog();
