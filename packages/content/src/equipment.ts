export type EquipmentRarity = 'Commun' | 'Rare' | 'Épique' | 'Légendaire';
export type EquipmentSlot = 'weapon' | 'focus' | 'armor' | 'relic';

export interface EquipmentEffects {
  shadowStrikeDamage?: number;
  spellMagnitudePercent?: number;
  captureExperienceBonusPercent?: number;
}

export interface EquipmentDef {
  id: string;
  title: string;
  description: string;
  image: string;
  rarity: EquipmentRarity;
  slot: EquipmentSlot;
  effects: EquipmentEffects;
}

export const equipment: readonly EquipmentDef[] = [
  { id: 'marches-sword', title: 'Épée des Marches', description: 'Une lame équilibrée forgée pour protéger les terres de la maison.', image: '/images/icons/warrior_icon.webp', rarity: 'Commun', slot: 'weapon', effects: { shadowStrikeDamage: 2 } },
  { id: 'ash-cleaver', title: 'Fendoir des Cendres', description: 'Une lourde épée qui renforce les frappes directes.', image: '/images/icons/brawler_icon.webp', rarity: 'Rare', slot: 'weapon', effects: { shadowStrikeDamage: 5 } },
  { id: 'veil-dagger', title: 'Dague du Voile', description: 'Une lame légère accordée aux mouvements furtifs.', image: '/images/icons/thief_icon.webp', rarity: 'Rare', slot: 'weapon', effects: { shadowStrikeDamage: 4 } },
  { id: 'oathblade', title: 'Lame du Serment', description: 'Une épée ancienne portant le serment des sentinelles.', image: '/images/icons/knight_icon.webp', rarity: 'Épique', slot: 'weapon', effects: { shadowStrikeDamage: 8 } },
  { id: 'nexus-focus', title: 'Focaliseur du Nexus', description: 'Un cristal accordé aux flux de magie.', image: '/images/icons/spell_icon.webp', rarity: 'Rare', slot: 'focus', effects: { spellMagnitudePercent: 8 } },
  { id: 'scarlet-focus', title: 'Focaliseur écarlate', description: 'Un foyer cristallin qui amplifie les sorts.', image: '/images/icons/fiery.webp', rarity: 'Épique', slot: 'focus', effects: { spellMagnitudePercent: 14 } },
  { id: 'marches-mail', title: 'Cotte des Marches', description: 'Une armure solide conçue pour les longues campagnes.', image: '/images/icons/heroic.webp', rarity: 'Commun', slot: 'armor', effects: {} },
  { id: 'relic-of-echoes', title: 'Relique des Échos', description: 'Une relique qui conserve la mémoire des résonances.', image: '/images/icons/ascended_icon.webp', rarity: 'Légendaire', slot: 'relic', effects: { spellMagnitudePercent: 18 } },
];

export function equipmentById(id: string): EquipmentDef | undefined {
  return equipment.find((item) => item.id === id);
}
