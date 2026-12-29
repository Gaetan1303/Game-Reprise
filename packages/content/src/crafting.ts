/**
 * Bâtiments du donjon et recettes de l'atelier (inspiration Whoremaster).
 *
 * Un bâtiment est construit une première fois puis monté en niveaux (1..maxLevel).
 * Chaque niveau coûte de l'or ET des matériaux, ajoute un entretien quotidien
 * et applique son effet à la boucle de gestion (end-day) ou aux invasions.
 */

export interface BuildingDef {
  id: string;
  title: string;
  description: string;
  image: string;
  maxLevel: number;
  /** Coût en or par niveau : index 0 = construction (niveau 1), index 1 = passage au niveau 2, etc. */
  goldCost: number[];
  /** Coût en matériaux par niveau, même indexation que goldCost. */
  materialCost: number[];
  /** Entretien quotidien en or par niveau atteint. */
  upkeepPerLevel: number;
  /** Description des effets, ligne par ligne. */
  effects: string[];
}

export const MAX_BUILDING_LEVEL = 3;

export const BUILDING_DEFINITIONS: readonly BuildingDef[] = [
  {
    id: 'workshop',
    title: 'Workshop',
    description: 'The crafting heart of the dungeon. Unlocks recipes and hones their costs.',
    image: '/images/rooms/unbuilt_other.webp',
    maxLevel: 3,
    goldCost: [400, 600, 900],
    materialCost: [10, 20, 35],
    upkeepPerLevel: 12,
    effects: [
      'Unlocks crafting at level 1',
      '-5% gold cost on every recipe per level',
      'Produces 2 materials per day per level',
    ],
  },
  {
    id: 'quarry',
    title: 'Quarry',
    description: 'A fresh cut into the rock of La Brèche-Sèche. Raw materials flow in daily.',
    image: '/images/rooms/unbuilt_other.webp',
    maxLevel: 3,
    goldCost: [350, 550, 800],
    materialCost: [0, 15, 30],
    upkeepPerLevel: 10,
    effects: ['Produces 4 materials per day per level'],
  },
  {
    id: 'storeroom',
    title: 'Storeroom',
    description: 'Racks, crates and careful inventory. Raises material storage and trims upkeep.',
    image: '/images/rooms/unbuilt_other.webp',
    maxLevel: 3,
    goldCost: [300, 450, 700],
    materialCost: [8, 16, 28],
    upkeepPerLevel: 8,
    effects: ['+80 material storage per level', '-4% daily upkeep per level'],
  },
  {
    id: 'guard-post',
    title: 'Guard Post',
    description: 'Fortified chokepoints manned around the clock. Raiders arrive weaker.',
    image: '/images/rooms/unbuilt_other.webp',
    maxLevel: 3,
    goldCost: [450, 650, 950],
    materialCost: [12, 24, 40],
    upkeepPerLevel: 15,
    effects: ['Raiders arrive with -4% HP per level'],
  },
  {
    id: 'bathhouse',
    title: 'Bathhouse',
    description: 'Steam, oils and quiet rooms. Your slaves recover from long nights.',
    image: '/images/rooms/unbuilt_other.webp',
    maxLevel: 3,
    goldCost: [350, 500, 750],
    materialCost: [10, 18, 32],
    upkeepPerLevel: 10,
    effects: ['+5% fatigue recovery for every slave per level'],
  },
];

export interface CraftRecipeDef {
  id: string;
  title: string;
  description: string;
  image: string;
  /** Item produit (ajouté au stock de l'atelier). */
  itemId: string;
  /** Coût de base en or, avant remise Workshop. */
  goldCost: number;
  materialCost: number;
  requiredWorkshopLevel: number;
}

export const CRAFT_RECIPES: readonly CraftRecipeDef[] = [
  {
    id: 'craft-silk-collar',
    title: 'Silk Collar',
    description: 'Weave a soft mark of ownership. +2 Charm.',
    image: '/images/craft/leather-strap_00001_.webp',
    itemId: 'silk-collar',
    goldCost: 180,
    materialCost: 6,
    requiredWorkshopLevel: 1,
  },
  {
    id: 'craft-riding-crop',
    title: 'Riding Crop',
    description: 'Shape leather into a firm reminder. +2 Obedience.',
    image: '/images/craft/iron-spikes_00001_.webp',
    itemId: 'riding-crop',
    goldCost: 180,
    materialCost: 8,
    requiredWorkshopLevel: 1,
  },
  {
    id: 'craft-perfume-vial',
    title: 'Perfume Vial',
    description: 'Distill an intoxicating blend. +25% Lust gained in training.',
    image: '/images/craft/mana-tincture_00001_.webp',
    itemId: 'perfume-vial',
    goldCost: 240,
    materialCost: 10,
    requiredWorkshopLevel: 2,
  },
  {
    id: 'craft-warding-talisman',
    title: 'Warding Talisman',
    description: 'Bind protective sigils into iron. +15 defense HP.',
    image: '/images/craft/refined-crystal_00001_.webp',
    itemId: 'warding-talisman',
    goldCost: 260,
    materialCost: 14,
    requiredWorkshopLevel: 2,
  },
  {
    id: 'craft-iron-cincture',
    title: 'Iron Cincture',
    description: 'A crafted-only corset of blackened steel. +25 defense HP.',
    image: '/images/craft/iron-ingot_00001_.webp',
    itemId: 'iron-cincture',
    goldCost: 320,
    materialCost: 22,
    requiredWorkshopLevel: 3,
  },
];

export function buildingFor(id: string): BuildingDef | undefined {
  return BUILDING_DEFINITIONS.find((building) => building.id === id);
}

export function craftRecipeFor(id: string): CraftRecipeDef | undefined {
  return CRAFT_RECIPES.find((recipe) => recipe.id === id);
}
