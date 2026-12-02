export interface DayEventDef {
  id: string;
  title: string;
  description: string;
  incomeBonusPercent: number;
  raiderHealthPercent: number;
  manaBonus: number;
}

export const dayEvents: readonly DayEventDef[] = [
  {
    id: 'merchant-caravan',
    title: 'Merchant Caravan',
    description: 'A busy market day increases income from assigned slaves.',
    incomeBonusPercent: 15,
    raiderHealthPercent: 100,
    manaBonus: 0,
  },
  {
    id: 'blood-moon',
    title: 'Blood Moon',
    description: 'The raiders arrive strengthened by the red moon.',
    incomeBonusPercent: 0,
    raiderHealthPercent: 120,
    manaBonus: 0,
  },
  {
    id: 'arcane-winds',
    title: 'Arcane Winds',
    description: 'A surge of magic restores one Mana before the raid.',
    incomeBonusPercent: 0,
    raiderHealthPercent: 100,
    manaBonus: 1,
  },
  {
    id: 'quiet-night',
    title: 'Quiet Night',
    description: 'The night is calm and the raiders arrive less prepared.',
    incomeBonusPercent: 0,
    raiderHealthPercent: 80,
    manaBonus: 0,
  },
];
