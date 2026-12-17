export const EQUIPMENT_SLOT_IDS = [
  'helm',
  'shoulders',
  'chest',
  'leggings',
  'boots',
  'weapon',
  'relic',
  'seal',
] as const;

export type EquipmentSlotId = typeof EQUIPMENT_SLOT_IDS[number];
export type ItemCategory = 'equipment' | 'consumable' | 'material' | 'special';
export type ItemRarity = 'N' | 'R' | 'SR' | 'SSR' | 'UR' | 'EX';

export interface ItemEffect {
  id: string;
  mode: 'add' | 'multiply' | 'trigger' | 'unique';
  value?: number;
  condition?: string;
  target?: string;
}

export interface ItemAffix {
  id: string;
  title: string;
  group: string;
  exclusionGroup?: string;
  value: number;
  budget: number;
  compatibleCategories: readonly ItemCategory[];
}

export interface ItemInstance {
  id: string;
  definitionId: string;
  affixes: ItemAffix[];
  locked?: boolean;
  favorite?: boolean;
}

export interface ItemStack {
  definitionId: string;
  quantity: number;
}

export interface InventoryState {
  id: string;
  ownerId: string;
  kind: 'hero' | 'domain' | 'mission' | 'person' | 'merchant' | 'reward' | 'temporary';
  capacity: number | null;
  instances: ItemInstance[];
  stacks: ItemStack[];
  access: 'owner' | 'manager' | 'trade' | 'read-only';
  allowedCategories: readonly ItemCategory[];
}

export interface EquipmentLoadout {
  id: string;
  name: string;
  slots: Partial<Record<EquipmentSlotId, string>>;
}

export interface EquipmentState {
  inventory: InventoryState;
  loadouts: EquipmentLoadout[];
  activeLoadoutId: string | null;
}

export interface ItemSet {
  id: string;
  title: string;
  thresholds: Array<{ count: number; effects: ItemEffect[] }>;
}

export interface LootTableEntry {
  definitionId: string;
  weight: number;
  minQuantity: number;
  maxQuantity: number;
  guaranteed?: boolean;
  unique?: boolean;
  condition?: string;
}

export interface LootTable {
  id: string;
  entries: LootTableEntry[];
}

export interface CraftingRecipe {
  id: string;
  itemId: string;
  materials: Record<string, number>;
  goldCost: bigint;
  buildingId?: string;
  durationTicks: number;
  requiredLevel: number;
  planId?: string;
}

export function createEquipmentState(definitionIds: readonly string[], ownerId = 'hero'): EquipmentState {
  const instances = definitionIds.map((definitionId) => ({
    id: `${ownerId}-${definitionId}`,
    definitionId,
    affixes: [],
  }));
  return {
    inventory: {
      id: `${ownerId}-inventory`,
      ownerId,
      kind: 'hero',
      capacity: null,
      instances,
      stacks: [],
      access: 'owner',
      allowedCategories: ['equipment', 'consumable', 'material', 'special'],
    },
    loadouts: [
      { id: 'combat', name: 'Combat', slots: {} },
      { id: 'exploration', name: 'Exploration', slots: {} },
      { id: 'management', name: 'Gestion', slots: {} },
    ],
    activeLoadoutId: 'combat',
  };
}

export function activeEquipmentLoadout(state: EquipmentState): EquipmentLoadout | null {
  return state.loadouts.find((loadout) => loadout.id === state.activeLoadoutId) ?? null;
}

export function instanceById(state: EquipmentState, instanceId: string): ItemInstance | undefined {
  return state.inventory.instances.find((instance) => instance.id === instanceId);
}

export function equipmentInstanceForDefinition(
  state: EquipmentState,
  definitionId: string,
): ItemInstance | undefined {
  return state.inventory.instances.find((instance) => instance.definitionId === definitionId);
}
