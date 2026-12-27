import type { CraftingItemDefinition } from '../../domain/src/crafting.js';

/** Processed intermediates; stored in the material stack category, typed as components. */
export const COMPONENT_DEFINITIONS: readonly CraftingItemDefinition[] = [
  { id: "iron-ingot", name: "Lingot de fer", description: "Lingot de fer · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "iron-spikes", name: "Pointes de fer", description: "Pointes de fer · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "rope", name: "Corde tressée", description: "Corde tressée · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "leather-strap", name: "Sangle de cuir", description: "Sangle de cuir · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "wooden-frame", name: "Cadre de bois", description: "Cadre de bois · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "distilled-solvent", name: "Solvant distillé", description: "Solvant distillé · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "herbal-extract", name: "Extrait d’herbes", description: "Extrait d’herbes · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "caustic-oil", name: "Huile caustique", description: "Huile caustique · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "refined-crystal", name: "Cristal raffiné", description: "Cristal raffiné · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
  { id: "volatile-powder", name: "Poudre volatile", description: "Poudre volatile · atelier du domaine.", kind: 'component', stackable: true, inventoryCategory: 'material' },
];
