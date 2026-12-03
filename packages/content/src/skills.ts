export type HeroClassFilter = 'any' | 'warden' | 'arcanist' | 'tactician';

export interface SkillEffects {
  upkeepDiscountPercent?: number;
  manaPerNight?: number;
  energyPerNight?: number;
  captureExperienceBonusPercent?: number;
  spellMagnitudePercent?: number;
  preparedSpellSlots?: number;
}

export interface SkillDef {
  id: string;
  title: string;
  description: string;
  classId: HeroClassFilter;
  requiredLevel: number;
  maxRank: number;
  effects: SkillEffects;
}

export const skills: readonly SkillDef[] = [
  {
    id: 'iron-logistics',
    title: 'Iron Logistics',
    description: 'Reduce daily upkeep by 3% per rank.',
    classId: 'any',
    requiredLevel: 2,
    maxRank: 3,
    effects: { upkeepDiscountPercent: 3 },
  },
  {
    id: 'hunters-instinct',
    title: "Hunter's Instinct",
    description: 'Gain 10% more experience from captures per rank.',
    classId: 'any',
    requiredLevel: 2,
    maxRank: 3,
    effects: { captureExperienceBonusPercent: 10 },
  },
  {
    id: 'mana-wellspring',
    title: 'Mana Wellspring',
    description: 'Restore 1 additional Mana after each night per rank.',
    classId: 'arcanist',
    requiredLevel: 3,
    maxRank: 2,
    effects: { manaPerNight: 1 },
  },
  {
    id: 'deep-focus',
    title: 'Deep Focus',
    description: 'Restore 1 additional Energy after each night per rank.',
    classId: 'tactician',
    requiredLevel: 3,
    maxRank: 2,
    effects: { energyPerNight: 1 },
  },
  {
    id: 'stern-command',
    title: 'Stern Command',
    description: 'Gain 15% more experience from captures per rank.',
    classId: 'warden',
    requiredLevel: 4,
    maxRank: 2,
    effects: { captureExperienceBonusPercent: 15 },
  },
  {
    id: 'arcane-breadth',
    title: 'Arcane Breadth',
    description: 'Prepare 1 additional spell before raids.',
    classId: 'arcanist',
    requiredLevel: 4,
    maxRank: 1,
    effects: { preparedSpellSlots: 1 },
  },
  {
    id: 'shadow-resonance',
    title: 'Shadow Resonance',
    description: 'Spells cast during raids are 15% stronger per rank.',
    classId: 'arcanist',
    requiredLevel: 5,
    maxRank: 3,
    effects: { spellMagnitudePercent: 15 },
  },
  {
    id: 'dungeon-taskmaster',
    title: 'Dungeon Taskmaster',
    description: 'Restore 1 additional Energy after each night per rank.',
    classId: 'warden',
    requiredLevel: 6,
    maxRank: 2,
    effects: { energyPerNight: 1 },
  },
];

export function skillById(id: string): SkillDef | undefined {
  return skills.find((skill) => skill.id === id);
}
