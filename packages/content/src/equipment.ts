export type EquipmentClassId = 'warden' | 'arcanist' | 'tactician';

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
  classId: EquipmentClassId;
  effects: EquipmentEffects;
}

export const equipment: readonly EquipmentDef[] = [
  {
    id: 'warden-oathblade',
    title: "Warden's Oathblade",
    description: 'A balanced blade that adds 4 damage to Shadow Strike.',
    image: '/images/icons/warrior_icon.webp',
    classId: 'warden',
    effects: { shadowStrikeDamage: 4 },
  },
  {
    id: 'arcanist-focus',
    title: "Arcanist's Focus",
    description: 'A crystal focus that strengthens spells by 10%.',
    image: '/images/icons/spell_icon.webp',
    classId: 'arcanist',
    effects: { spellMagnitudePercent: 10 },
  },
  {
    id: 'tactician-standard',
    title: "Tactician's Standard",
    description: 'A field standard that grants 10% more capture experience.',
    image: '/images/icons/heroic.webp',
    classId: 'tactician',
    effects: { captureExperienceBonusPercent: 10 },
  },
];

export function equipmentById(id: string): EquipmentDef | undefined {
  return equipment.find((item) => item.id === id);
}
