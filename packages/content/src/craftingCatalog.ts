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
export const CRAFTING_RECIPE_DEFINITIONS: readonly CraftingRecipeDefinition[] = [
  { id: "forge-iron-ingot", name: "Lingot de fer", description: "Fabrication : Lingot de fer", station: 'workshop', requiredStationLevel: 1, goldCost: 10n, enabled: true, inputs: [{ itemId: "iron-ore", quantity: 3 }, { itemId: "charcoal", quantity: 1 }], output: { itemId: "iron-ingot", quantity: 1 } },
  { id: "forge-iron-spikes", name: "Pointes de fer", description: "Fabrication : Pointes de fer", station: 'workshop', requiredStationLevel: 1, goldCost: 5n, enabled: true, inputs: [{ itemId: "iron-ingot", quantity: 1 }], output: { itemId: "iron-spikes", quantity: 4 } },
  { id: "forge-rope", name: "Corde tressée", description: "Fabrication : Corde tressée", station: 'workshop', requiredStationLevel: 1, goldCost: 0n, enabled: true, inputs: [{ itemId: "hemp-fiber", quantity: 3 }], output: { itemId: "rope", quantity: 1 } },
  { id: "forge-leather-strap", name: "Sangle de cuir", description: "Fabrication : Sangle de cuir", station: 'workshop', requiredStationLevel: 1, goldCost: 0n, enabled: true, inputs: [{ itemId: "cured-hide", quantity: 2 }], output: { itemId: "leather-strap", quantity: 2 } },
  { id: "forge-wooden-frame", name: "Cadre de bois", description: "Fabrication : Cadre de bois", station: 'workshop', requiredStationLevel: 1, goldCost: 5n, enabled: true, inputs: [{ itemId: "hardwood", quantity: 3 }], output: { itemId: "wooden-frame", quantity: 1 } },
  { id: "alchemy-distilled-solvent", name: "Solvant distillé", description: "Fabrication : Solvant distillé", station: 'workshop', requiredStationLevel: 1, goldCost: 5n, enabled: true, inputs: [{ itemId: "spring-water", quantity: 3 }, { itemId: "charcoal", quantity: 1 }], output: { itemId: "distilled-solvent", quantity: 2 } },
  { id: "alchemy-herbal-extract", name: "Extrait d’herbes", description: "Fabrication : Extrait d’herbes", station: 'workshop', requiredStationLevel: 1, goldCost: 5n, enabled: true, inputs: [{ itemId: "healing-herb", quantity: 3 }, { itemId: "distilled-solvent", quantity: 1 }], output: { itemId: "herbal-extract", quantity: 1 } },
  { id: "alchemy-caustic-oil", name: "Huile caustique", description: "Fabrication : Huile caustique", station: 'workshop', requiredStationLevel: 2, goldCost: 10n, enabled: true, inputs: [{ itemId: "sulfur", quantity: 2 }, { itemId: "distilled-solvent", quantity: 1 }], output: { itemId: "caustic-oil", quantity: 1 } },
  { id: "alchemy-volatile-powder", name: "Poudre volatile", description: "Fabrication : Poudre volatile", station: 'workshop', requiredStationLevel: 2, goldCost: 10n, enabled: true, inputs: [{ itemId: "sulfur", quantity: 2 }, { itemId: "charcoal", quantity: 1 }], output: { itemId: "volatile-powder", quantity: 2 } },
  { id: "alchemy-refined-crystal", name: "Cristal raffiné", description: "Fabrication : Cristal raffiné", station: 'workshop', requiredStationLevel: 2, goldCost: 20n, enabled: true, inputs: [{ itemId: "arcane-crystal", quantity: 2 }, { itemId: "charcoal", quantity: 1 }], output: { itemId: "refined-crystal", quantity: 1 } },
  { id: "alchemy-mana-tincture", name: "Teinture de mana", description: "Fabrication : Teinture de mana", station: 'workshop', requiredStationLevel: 1, goldCost: 10n, enabled: true, inputs: [{ itemId: "herbal-extract", quantity: 1 }, { itemId: "arcane-crystal", quantity: 1 }], output: { itemId: "mana-tincture", quantity: 1 } },
  { id: "alchemy-greater-mana-elixir", name: "Grand élixir de mana", description: "Fabrication : Grand élixir de mana", station: 'workshop', requiredStationLevel: 2, goldCost: 20n, enabled: true, inputs: [{ itemId: "herbal-extract", quantity: 1 }, { itemId: "refined-crystal", quantity: 1 }], output: { itemId: "greater-mana-elixir", quantity: 1 } },
  { id: "trapwork-snare", name: "Collet", description: "Fabrication : Collet", station: 'workshop', requiredStationLevel: 1, goldCost: 10n, enabled: true, inputs: [{ itemId: "rope", quantity: 1 }, { itemId: "iron-spikes", quantity: 2 }, { itemId: "hardwood", quantity: 1 }], output: { itemId: "trap:snare", quantity: 1 } },
  { id: "trapwork-spike-ball", name: "Boule à pointes", description: "Fabrication : Boule à pointes", station: 'workshop', requiredStationLevel: 2, goldCost: 20n, enabled: true, inputs: [{ itemId: "iron-ingot", quantity: 2 }, { itemId: "rope", quantity: 1 }, { itemId: "iron-spikes", quantity: 2 }, { itemId: "wooden-frame", quantity: 1 }], output: { itemId: "trap:dart-wall", quantity: 1 } },
  { id: "trapwork-dart", name: "Piège à fléchettes", description: "Fabrication : Piège à fléchettes", station: 'workshop', requiredStationLevel: 2, goldCost: 40n, enabled: true, inputs: [{ itemId: "wooden-frame", quantity: 1 }, { itemId: "iron-spikes", quantity: 4 }, { itemId: "caustic-oil", quantity: 2 }, { itemId: "leather-strap", quantity: 1 }, { itemId: "rope", quantity: 1 }], output: { itemId: "trap:dart", quantity: 1 } },
  { id: "trapwork-fire-rune", name: "Rune de feu", description: "Fabrication : Rune de feu", station: 'workshop', requiredStationLevel: 3, goldCost: 60n, enabled: true, inputs: [{ itemId: "refined-crystal", quantity: 2 }, { itemId: "volatile-powder", quantity: 3 }, { itemId: "iron-ingot", quantity: 2 }], output: { itemId: "trap:fire-rune", quantity: 1 } },
];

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
