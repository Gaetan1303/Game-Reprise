export interface SpellDef {
  id: string;
  title: string;
  image: string;
  tags: string[];
  cooldownTicks: number;
  manaCost: number;
  manaSteal?: number;
  soulEffect?: 'marked' | 'roar' | 'shell' | 'slow' | 'mirage' | 'summon' | 'dispel' | 'linked';
  effect: 'damage' | 'heal' | 'lust' | 'control' | 'buff' | 'debuff';
  magnitude: number;
  durationTicks: number;
  requiredLevel: number;
}

export const spells: readonly SpellDef[] = [
  { id: 'ember-bolt', title: 'Ember Bolt', image: '/images/spells/ember-bolt.webp', tags: ['fire', 'damage'], cooldownTicks: 2, manaCost: 1, effect: 'damage', magnitude: 14, durationTicks: 0, requiredLevel: 1 },
  { id: 'mending-light', title: 'Mending Light', image: '/images/spells/mending-light.webp', tags: ['light', 'healing'], cooldownTicks: 4, manaCost: 1, effect: 'heal', magnitude: 10, durationTicks: 0, requiredLevel: 1 },
  { id: 'siren-call', title: 'Siren Call', image: '/images/icons/lust_icon.webp', tags: ['lust', 'charm'], cooldownTicks: 3, manaCost: 1, effect: 'lust', magnitude: 22, durationTicks: 0, requiredLevel: 2 },
  { id: 'spank', title: 'Spank', image: '/images/icons/lust_icon.webp', tags: ['lust', 'mana-drain'], cooldownTicks: 4, manaCost: 1, manaSteal: 3, effect: 'lust', magnitude: 18, durationTicks: 0, requiredLevel: 1 },
  { id: 'lust-siphon', title: 'Lust Siphon', image: '/images/icons/lust_icon.webp', tags: ['lust', 'mana-drain'], cooldownTicks: 5, manaCost: 2, manaSteal: 3, effect: 'lust', magnitude: 28, durationTicks: 0, requiredLevel: 4 },
  { id: 'binding-word', title: 'Binding Word', image: '/images/spells/binding-word.webp', tags: ['control', 'arcane'], cooldownTicks: 4, manaCost: 1, effect: 'control', magnitude: 1, durationTicks: 2, requiredLevel: 3 },
  { id: 'war-chant', title: 'War Chant', image: '/images/spells/war-chant.webp', tags: ['support', 'buff'], cooldownTicks: 4, manaCost: 1, effect: 'buff', magnitude: 4, durationTicks: 3, requiredLevel: 3 },
  { id: 'frailty', title: 'Frailty', image: '/images/spells/frailty.webp', tags: ['debuff', 'shadow'], cooldownTicks: 4, manaCost: 1, effect: 'debuff', magnitude: 0.5, durationTicks: 3, requiredLevel: 4 },
  { id: 'jolt', title: 'Jolt', image: '/images/spells/jolt.webp', tags: ['lightning', 'damage'], cooldownTicks: 3, manaCost: 2, effect: 'damage', magnitude: 20, durationTicks: 0, requiredLevel: 2 },
  { id: 'hypnosis', title: 'Hypnosis', image: '/images/spells/hypnosis.webp', tags: ['control', 'mind'], cooldownTicks: 5, manaCost: 2, effect: 'control', magnitude: 1, durationTicks: 3, requiredLevel: 3 },
  { id: 'shatter', title: 'Shatter', image: '/images/spells/shatter.webp', tags: ['debuff', 'arcane'], cooldownTicks: 4, manaCost: 2, effect: 'debuff', magnitude: 0.65, durationTicks: 3, requiredLevel: 4 },
];

export function spellClock(spell: SpellDef, worldTick: number, lordTurn: number): number {
  return spell.tags.includes('soul') ? lordTurn : worldTick;
}

export function spellRequiresTargetMana(spell: SpellDef): boolean {
  return spell.manaSteal !== undefined && spell.id !== 'spank';
}

export function spellTargetMagnitudeMultiplier(spell: SpellDef, targetMana: number): number {
  return spell.id === 'spank' && targetMana <= 0 ? 2 : 1;
}

export function scaledSpellMagnitude(spell: SpellDef, bonusPercent = 0): number {
  const magnitude = spell.magnitude * (100 + bonusPercent) / 100;
  // A damage share or miss probability cannot exceed 100%.
  return spell.soulEffect === 'linked' || spell.soulEffect === 'mirage'
    ? Math.min(1, magnitude)
    : magnitude;
}
