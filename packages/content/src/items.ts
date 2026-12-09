/**
 * Catalogue d'objets équipables par les slaves.
 * Un objet est acheté une fois (or) puis porté : il applique ses bonus tant
 * qu'il reste équipé. Une slave porte au maximum MAX_SLAVE_EQUIPPED items.
 */
export interface ItemEffects {
  /** Bonus flat de charme. */
  charm?: number;
  /** Bonus flat d'obéissance. */
  obedience?: number;
  /** Pourcentage de lust supplémentaire gagné lors des séances. */
  lustGainPercent?: number;
  /** Pourcentage de revenu quotidien supplémentaire. */
  incomePercent?: number;
  /** Points de vie de défense supplémentaires lors des invasions. */
  defenseHp?: number;
  /** Pourcentage de récupération de fatigue supplémentaire. */
  fatigueRecoveryPercent?: number;
}

export interface ItemDef {
  id: string;
  title: string;
  description: string;
  /** Prix d'achat en or. */
  cost: number;
  rarity: 'common' | 'rare' | 'mythic' | 'legendary';
  /** Card background. Replaceable without changing the equipment UI contract. */
  image: string;
  /** Uniquement obtenable par le craft de l'atelier — jamais à l'achat. */
  craftOnly?: boolean;
  effects: ItemEffects;
}

export const MAX_SLAVE_EQUIPPED = 2;

export const items: readonly ItemDef[] = [
  {
    id: 'silk-collar',
    title: 'Silk Collar',
    description: 'A soft mark of ownership. +2 Charm.',
    cost: 300,
    rarity: 'common',
    image: '/images/icons/obedience_icon.webp',
    effects: { charm: 2 },
  },
  {
    id: 'riding-crop',
    title: 'Riding Crop',
    description: 'A firm reminder of who commands. +2 Obedience.',
    cost: 300,
    rarity: 'rare',
    image: '/images/icons/strength_icon.webp',
    effects: { obedience: 2 },
  },
  {
    id: 'perfume-vial',
    title: 'Perfume Vial',
    description: 'An intoxicating blend. +25% Lust gained in training.',
    cost: 400,
    rarity: 'rare',
    image: '/images/icons/libido_icon.webp',
    effects: { lustGainPercent: 25 },
  },
  {
    id: 'gilded-anklet',
    title: 'Gilded Anklet',
    description: 'A costly ornament that draws generous patrons. +10% income.',
    cost: 500,
    rarity: 'mythic',
    image: '/images/icons/treasure_icon.webp',
    effects: { incomePercent: 10 },
  },
  {
    id: 'warding-talisman',
    title: 'Warding Talisman',
    description: 'Wards off the worst blows. +15 defense HP.',
    cost: 600,
    rarity: 'legendary',
    image: '/images/icons/blessing_icon.webp',
    effects: { defenseHp: 15 },
  },
  {
    id: 'warm-blanket',
    title: 'Warm Blanket',
    description: 'Rest comes easier. +20% fatigue recovery.',
    cost: 350,
    rarity: 'common',
    image: '/images/icons/restoration.webp',
    effects: { fatigueRecoveryPercent: 20 },
  },
  {
    id: 'iron-cincture',
    title: 'Iron Cincture',
    description: 'A blackened steel corset, forged only in the workshop. +25 defense HP.',
    cost: 0,
    rarity: 'rare',
    image: '/images/icons/strength_icon.webp',
    effects: { defenseHp: 25 },
    craftOnly: true,
  },
];

export function itemFor(id: string): ItemDef | undefined {
  return items.find((item) => item.id === id);
}

export function describeItemEffects(effects: ItemEffects): string {
  const parts: string[] = [];
  if (effects.charm !== undefined) parts.push(`+${effects.charm} Charm`);
  if (effects.obedience !== undefined) parts.push(`+${effects.obedience} Obedience`);
  if (effects.lustGainPercent !== undefined) parts.push(`+${effects.lustGainPercent}% Lust gain`);
  if (effects.incomePercent !== undefined) parts.push(`+${effects.incomePercent}% income`);
  if (effects.defenseHp !== undefined) parts.push(`+${effects.defenseHp} defense HP`);
  if (effects.fatigueRecoveryPercent !== undefined) {
    parts.push(`+${effects.fatigueRecoveryPercent}% fatigue recovery`);
  }
  return parts.join(' · ');
}
