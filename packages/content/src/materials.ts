import type { CraftingItemDefinition } from '../../domain/src/crafting.js';

/** Raw materials for the deterministic domain-crafting reserve. Populate after content approval. */
export const MATERIAL_DEFINITIONS: readonly CraftingItemDefinition[] = [
  { id: "iron-ore", name: "Minerai de fer", description: "Minerai de fer · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "charcoal", name: "Charbon de bois", description: "Charbon de bois · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "hardwood", name: "Bois dur", description: "Bois dur · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "hemp-fiber", name: "Fibre de chanvre", description: "Fibre de chanvre · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "cured-hide", name: "Cuir tanné", description: "Cuir tanné · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "healing-herb", name: "Herbe médicinale", description: "Herbe médicinale · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "spring-water", name: "Eau de source", description: "Eau de source · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "sulfur", name: "Soufre", description: "Soufre · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
  { id: "arcane-crystal", name: "Cristal arcanique", description: "Cristal arcanique · atelier du domaine.", kind: 'material', stackable: true, inventoryCategory: 'material' },
];
