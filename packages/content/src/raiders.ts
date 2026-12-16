export interface RaiderProfileDef {
  id: string;
  title: string;
  image: string;
  hp: number;
  damage: number;
  traits: string[];
  resistances: {
    damage: number;
    lust: number;
    control: number;
  };
}

export const raiderProfiles: readonly RaiderProfileDef[] = [
  {
    id: 'hunter',
    title: 'Hunter',
    image: '/images/classes/hunter/0/calm/0_00001_.webp',
    hp: 82,
    damage: 7,
    traits: ['quick', 'trapwise'],
    resistances: { damage: 0, lust: 10, control: 0 },
  },
  {
    id: 'sorcerer',
    title: 'Sorcerer',
    image: '/images/classes/sorceress/0/calm/0_00001_.webp',
    hp: 112,
    damage: 12,
    traits: ['disciplined', 'lust-resistant'],
    resistances: { damage: 15, lust: 35, control: 20 },
  },
  {
    id: 'knight',
    title: 'Knight',
    image: '/images/classes/knight/0/calm/0_00001_.webp',
    hp: 74,
    damage: 6,
    traits: ['arcane', 'fragile'],
    resistances: { damage: 0, lust: 0, control: 5 },
  },
  {
    id: 'warrior',
    title: 'Warrior',
    image: '/images/classes/warrior/0/calm/0_00001_.webp',
    hp: 96,
    damage: 10,
    traits: ['parry', 'steadfast'],
    resistances: { damage: 20, lust: 0, control: 0 },
  },
  {
    id: 'priestess',
    title: 'Priestess',
    image: '/images/classes/priestess/0/calm/0_00001_.webp',
    hp: 88,
    damage: 8,
    traits: ['resolute', 'healer'],
    resistances: { damage: 5, lust: 10, control: 15 },
  },
  {
    id: 'thief',
    title: 'Thief',
    image: '/images/classes/thief/0/calm/0_00001_.webp',
    hp: 76,
    damage: 9,
    traits: ['quick', 'evasive'],
    resistances: { damage: 10, lust: 0, control: 5 },
  },
  {
    id: 'alchemist',
    title: 'Alchemist',
    image: '/images/classes/alchemist/0/calm/0_00001_.webp',
    hp: 90,
    damage: 8,
    traits: ['resourceful', 'poisonwise'],
    resistances: { damage: 0, lust: 5, control: 10 },
  },
  {
    id: 'witch',
    title: 'Witch',
    image: '/images/classes/witch/Nouveau dossier/calm/0_00001_.webp',
    hp: 78,
    damage: 9,
    traits: ['arcane', 'fragile'],
    resistances: { damage: 0, lust: 5, control: 5 },
  },
  {
    id: 'dancer',
    title: 'Dancer',
    image: '/images/classes/dancer/0/calm/0_00001_.webp',
    hp: 80,
    damage: 7,
    traits: ['agile', 'charming'],
    resistances: { damage: 5, lust: 0, control: 5 },
  },
  {
    id: 'brawler',
    title: 'Brawler',
    image: '/images/classes/brawler/0/calm/0_00001_.webp',
    hp: 105,
    damage: 12,
    traits: ['strong', 'steadfast'],
    resistances: { damage: 15, lust: 5, control: 0 },
  },
];
