export interface SpellDef {
  id: string;
  title: string;
  tags: string[];
  cooldownTicks: number;
  manaCost: number;
  effect: 'damage' | 'heal' | 'lust' | 'control' | 'buff' | 'debuff';
  magnitude: number;
  durationTicks: number;
  requiredLevel: number;
}

export const spells: readonly SpellDef[] = [
  { id: 'ember-bolt', title: 'Ember Bolt', tags: ['fire', 'damage'], cooldownTicks: 2, manaCost: 1, effect: 'damage', magnitude: 14, durationTicks: 0, requiredLevel: 1 },
  { id: 'mending-light', title: 'Mending Light', tags: ['light', 'healing'], cooldownTicks: 4, manaCost: 1, effect: 'heal', magnitude: 10, durationTicks: 0, requiredLevel: 1 },
  { id: 'siren-call', title: 'Siren Call', tags: ['lust', 'charm'], cooldownTicks: 3, manaCost: 1, effect: 'lust', magnitude: 22, durationTicks: 0, requiredLevel: 2 },
  { id: 'binding-word', title: 'Binding Word', tags: ['control', 'arcane'], cooldownTicks: 4, manaCost: 1, effect: 'control', magnitude: 1, durationTicks: 2, requiredLevel: 3 },
  { id: 'war-chant', title: 'War Chant', tags: ['support', 'buff'], cooldownTicks: 4, manaCost: 1, effect: 'buff', magnitude: 4, durationTicks: 3, requiredLevel: 3 },
  { id: 'frailty', title: 'Frailty', tags: ['debuff', 'shadow'], cooldownTicks: 4, manaCost: 1, effect: 'debuff', magnitude: 0.5, durationTicks: 3, requiredLevel: 4 },
];
