import type { CraftingItemDefinition, CraftingRecipeDefinition } from '../../../packages/domain/src/crafting.js';

/**
 * Catalogues du premier lot. Les tableaux restent vides tant que les ressources,
 * recettes, quantités et coûts n'ont pas été validés par le game design.
 */
export const CRAFTING_ITEM_DEFINITIONS: readonly CraftingItemDefinition[] = [];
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
    if (!item.id || itemIds.has(item.id)) throw new Error(`Duplicate crafting item id: ${item.id}`);
    itemIds.add(item.id);
  }
  const recipeIds = new Set<string>();
  for (const recipe of CRAFTING_RECIPE_DEFINITIONS) {
    if (!recipe.id || recipeIds.has(recipe.id)) throw new Error(`Duplicate crafting recipe id: ${recipe.id}`);
    recipeIds.add(recipe.id);
  }
}
