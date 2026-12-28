import { describe, expect, it } from 'vitest';
import {
  applyCraftingInventoryTransaction,
  canUseCraftingConsumable,
  createDomainInventory,
  quoteCrafting,
  validateCraftingItem,
  type CraftingItemDefinition,
  type CraftingRecipeDefinition,
} from './crafting.js';

const ore: CraftingItemDefinition = {
  id: 'test-ore', name: 'Minerai de test', kind: 'material', description: 'Matière de test.',
  stackable: true, inventoryCategory: 'material',
};
const tonic: CraftingItemDefinition = {
  id: 'test-tonic', name: 'Tonique de test', kind: 'consumable', description: 'Consommable de test.',
  stackable: true, inventoryCategory: 'consumable', usableBy: ['hero', 'resident'],
};
const recipe: CraftingRecipeDefinition = {
  id: 'test-tonic-recipe', name: 'Tonique de test', description: 'Recette déterministe de test.',
  station: 'workshop', requiredStationLevel: 1,
  inputs: [{ itemId: ore.id, quantity: 2 }], output: { itemId: tonic.id, quantity: 1 },
  goldCost: 5n, enabled: true,
};

describe('crafting domain', () => {
  it('creates a domain reserve isolated from hero inventories', () => {
    const inventory = createDomainInventory();
    expect(inventory.kind).toBe('domain');
    expect(inventory.ownerId).toBe('dungeon');
    expect(inventory.instances).toEqual([]);
    expect(inventory.stacks).toEqual([]);
  });

  it('quotes fixed ingredients and gold without randomness', () => {
    const inventory = { ...createDomainInventory(), stacks: [{ definitionId: ore.id, quantity: 1 }] };
    expect(quoteCrafting(inventory, recipe, { stationLevel: 1, goldAvailable: 10n })).toEqual({
      recipeId: recipe.id, available: false, reason: 'Matériaux ou composants insuffisants.',
      missing: [{ itemId: ore.id, quantity: 1 }], goldCost: 5n,
    });
    expect(quoteCrafting(inventory, recipe, { stationLevel: 0, goldAvailable: 10n }).reason).toMatch(/niveau 1/i);
  });

  it('applies a deterministic transaction without mutating its source inventory', () => {
    const inventory = { ...createDomainInventory(), stacks: [{ definitionId: ore.id, quantity: 4 }] };
    const result = applyCraftingInventoryTransaction(inventory, recipe);
    expect(inventory.stacks).toEqual([{ definitionId: ore.id, quantity: 4 }]);
    expect(result.inventory.stacks).toEqual([
      { definitionId: ore.id, quantity: 2 }, { definitionId: tonic.id, quantity: 1 },
    ]);
    expect(result.consumed).toEqual([{ itemId: ore.id, quantity: 2 }]);
    expect(result.produced).toEqual({ itemId: tonic.id, quantity: 1 });
  });

  it('reports the scaled ingredients actually consumed when an inheritance multiplier applies', () => {
    const inventory = { ...createDomainInventory(), stacks: [{ definitionId: ore.id, quantity: 4 }] };
    const result = applyCraftingInventoryTransaction(inventory, recipe, { materialCostMultiplier: 0.5 });
    expect(result.inventory.stacks).toEqual([
      { definitionId: ore.id, quantity: 3 }, { definitionId: tonic.id, quantity: 1 },
    ]);
    expect(result.consumed).toEqual([{ itemId: ore.id, quantity: 1 }]);
    expect(result.produced).toEqual({ itemId: tonic.id, quantity: 1 });
  });

  it('requires an explicit user allow-list for consumables', () => {
    expect(canUseCraftingConsumable(tonic, 'hero')).toBe(true);
    expect(canUseCraftingConsumable(tonic, 'resident')).toBe(true);
    expect(canUseCraftingConsumable(ore, 'hero')).toBe(false);
    expect(() => validateCraftingItem({ ...tonic, usableBy: [] })).toThrow(/users/);
  });

  it('does not execute unvalidated recipes', () => {
    expect(quoteCrafting(createDomainInventory(), { ...recipe, enabled: false }, { stationLevel: 1, goldAvailable: 100n }).reason)
      .toBe('Cette recette n’est pas encore validée.');
    expect(() => applyCraftingInventoryTransaction(createDomainInventory(), { ...recipe, enabled: false })).toThrow(/pas encore validée/);
  });
});
