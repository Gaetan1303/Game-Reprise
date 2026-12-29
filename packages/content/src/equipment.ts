import type { EquipmentSlotId, ItemAffix, ItemEffect, ItemRarity } from '../../domain/src/equipment.js';

export type EquipmentRarity = 'Commun' | 'Rare' | 'Épique' | 'Légendaire';
export type EquipmentSlot = EquipmentSlotId;

export interface EquipmentEffects {
  shadowStrikeDamage?: number;
  defenseHp?: number;
  spellMagnitudePercent?: number;
  captureExperienceBonusPercent?: number;
}

export interface EquipmentDef {
  id: string;
  title: string;
  description: string;
  image: string;
  rarity: EquipmentRarity;
  rarityTier: ItemRarity;
  slot: EquipmentSlot;
  slots: readonly EquipmentSlot[];
  category: 'equipment';
  itemLevel: number;
  requiredLevel: number;
  stackable: false;
  value: number;
  unique?: boolean;
  setId?: string;
  affixes: readonly ItemAffix[];
  effects: EquipmentEffects;
  explicitEffects: readonly ItemEffect[];
}

export const equipment: readonly EquipmentDef[] = [
  { id: 'marches-sword', title: 'Épée des Marches', description: 'Une lame équilibrée forgée pour protéger les terres de la maison.', image: '/images/equipment/marches-sword_00001_.webp', rarity: 'Commun', rarityTier: 'N', slot: 'weapon', slots: ['weapon'], category: 'equipment', itemLevel: 1, requiredLevel: 1, stackable: false, value: 120, affixes: [], effects: { shadowStrikeDamage: 2 }, explicitEffects: [] },
  { id: 'ash-cleaver', title: 'Fendoir des Cendres', description: 'Une lourde épée qui renforce les frappes directes.', image: '/images/equipment/ash-cleaver_00001_.webp', rarity: 'Rare', rarityTier: 'R', slot: 'weapon', slots: ['weapon'], category: 'equipment', itemLevel: 3, requiredLevel: 2, stackable: false, value: 260, affixes: [], effects: { shadowStrikeDamage: 5 }, explicitEffects: [] },
  { id: 'veil-dagger', title: 'Dague du Voile', description: 'Une lame légère accordée aux mouvements furtifs.', image: '/images/equipment/veil-dagger_00001_.webp', rarity: 'Rare', rarityTier: 'R', slot: 'weapon', slots: ['weapon'], category: 'equipment', itemLevel: 3, requiredLevel: 2, stackable: false, value: 240, affixes: [], effects: { shadowStrikeDamage: 4 }, explicitEffects: [] },
  { id: 'oathblade', title: 'Lame du Serment', description: 'Une épée ancienne portant le serment des sentinelles.', image: '/images/equipment/oathblade_00001_.webp', rarity: 'Épique', rarityTier: 'SR', slot: 'weapon', slots: ['weapon'], category: 'equipment', itemLevel: 5, requiredLevel: 4, stackable: false, value: 520, affixes: [], effects: { shadowStrikeDamage: 8 }, explicitEffects: [] },
  { id: 'nexus-focus', title: 'Focaliseur du Nexus', description: 'Un cristal accordé aux flux de magie.', image: '/images/equipment/nexus-focus_00001_.webp', rarity: 'Rare', rarityTier: 'R', slot: 'seal', slots: ['seal'], category: 'equipment', itemLevel: 3, requiredLevel: 2, stackable: false, value: 280, affixes: [], effects: { spellMagnitudePercent: 15 }, explicitEffects: [] },
  { id: 'scarlet-focus', title: 'Focaliseur écarlate', description: 'Un foyer cristallin qui amplifie les sorts.', image: '/images/equipment/scarlet-focus_00001_.webp', rarity: 'Épique', rarityTier: 'SR', slot: 'seal', slots: ['seal'], category: 'equipment', itemLevel: 5, requiredLevel: 4, stackable: false, value: 560, affixes: [], effects: { spellMagnitudePercent: 22 }, explicitEffects: [] },
  { id: 'marches-mail', title: 'Cotte des Marches', description: 'Une armure solide conçue pour les longues campagnes.', image: '/images/equipment/marches-mail_00001_.webp', rarity: 'Commun', rarityTier: 'N', slot: 'chest', slots: ['chest'], category: 'equipment', itemLevel: 1, requiredLevel: 1, stackable: false, value: 130, affixes: [], effects: { defenseHp: 15 }, explicitEffects: [] },
  { id: 'relic-of-echoes', title: 'Relique des Échos', description: 'Une relique qui conserve la mémoire des résonances.', image: '/images/equipment/relic-of-echoes_00001_.webp', rarity: 'Légendaire', rarityTier: 'UR', slot: 'relic', slots: ['relic'], category: 'equipment', itemLevel: 7, requiredLevel: 6, stackable: false, value: 900, affixes: [], effects: { spellMagnitudePercent: 30 }, explicitEffects: [] },
];

export function equipmentById(id: string): EquipmentDef | undefined {
  return equipment.find((item) => item.id === id);
}
