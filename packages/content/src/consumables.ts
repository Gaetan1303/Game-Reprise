import type { CraftingItemDefinition } from '../../domain/src/crafting.js';

/** Consumables must declare usableBy: hero, resident, or both. */
export const CONSUMABLE_DEFINITIONS: readonly CraftingItemDefinition[] = [
  { id: "mana-tincture", name: "Teinture de mana", description: "Teinture de mana · atelier du domaine.", kind: 'consumable', stackable: true, inventoryCategory: 'consumable', usableBy: ['hero'] },
  { id: "greater-mana-elixir", name: "Grand élixir de mana", description: "Grand élixir de mana · atelier du domaine.", kind: 'consumable', stackable: true, inventoryCategory: 'consumable', usableBy: ['hero'] },
];
