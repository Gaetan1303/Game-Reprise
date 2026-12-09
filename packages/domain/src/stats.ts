/** Canonical RPG statistic definitions and deterministic effect resolution. */
export const PRIMARY_STAT_IDS = ['strength', 'magic', 'espionage', 'craft', 'diplomacy', 'command'] as const;
export type PrimaryStatId = (typeof PRIMARY_STAT_IDS)[number];
export const AFFINITY_IDS = ['ESP', 'ESE', 'TRA'] as const;
export type AffinityId = (typeof AFFINITY_IDS)[number];
export type PrimaryStats = Record<PrimaryStatId, number>;
export type Affinities = Record<AffinityId, number>;
export const PRIMARY_STAT_BASE = 8;
export const PRIMARY_STAT_CREATION_MAX = 18;
export const PRIMARY_STAT_CREATION_POINTS = 10;
export const AFFINITY_MIN = 0;
export const AFFINITY_MAX = 20;
export const AFFINITY_CREATION_MAX = 10;

export const PRIMARY_STAT_DEFINITIONS: Readonly<Record<PrimaryStatId, { label: string; description: string }>> = Object.freeze({
  strength: { label: 'Strength', description: 'Physical damage, force actions and breaking defenses.' },
  magic: { label: 'Magic', description: 'Spell power, mana manipulation and magical defense.' },
  espionage: { label: 'Espionage', description: 'Initiative, detection, stealth and countermeasures.' },
  craft: { label: 'Craft', description: 'Traps, repairs, rooms and equipment.' },
  diplomacy: { label: 'Diplomacy', description: 'Negotiation, recruitment and reducing tensions.' },
  command: { label: 'Command', description: 'Allied efficiency, coordination and defenses.' },
});
export function defaultPrimaryStats(): PrimaryStats {
  return Object.fromEntries(PRIMARY_STAT_IDS.map((id) => [id, PRIMARY_STAT_BASE])) as PrimaryStats;
}
export function defaultAffinities(): Affinities { return { ESP: 0, ESE: 0, TRA: 0 }; }
export function statModifier(value: number): number { return Math.floor((value - 10) / 2); }
export function normalizePrimaryStats(value: unknown): PrimaryStats {
  const source = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  const legacy: Partial<Record<PrimaryStatId, string>> = { strength: 'might', magic: 'arcane', espionage: 'cunning' };
  const result = defaultPrimaryStats();
  for (const id of PRIMARY_STAT_IDS) {
    const raw = source[id] ?? (legacy[id] === undefined ? undefined : source[legacy[id]!]);
    if (typeof raw === 'number' && Number.isFinite(raw)) result[id] = Math.max(PRIMARY_STAT_BASE, Math.floor(raw));
  }
  return result;
}
export function normalizeAffinities(value: unknown): Affinities {
  const source = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  const result = defaultAffinities();
  for (const id of AFFINITY_IDS) {
    const raw = source[id];
    if (typeof raw === 'number' && Number.isFinite(raw)) result[id] = Math.max(AFFINITY_MIN, Math.min(AFFINITY_MAX, Math.floor(raw)));
  }
  return result;
}
export type EffectUnit = 'points' | 'percent' | 'multiplier';
export type EffectStacking = 'additive' | 'multiplicative' | 'best' | 'non-stackable';
export interface StatEffect { id: string; target: string; value: number; unit: EffectUnit; source: string; duration: number | 'permanent'; stacking: EffectStacking; }
export type EffectDirection = 'higher' | 'lower';
export interface EffectTargetRule { id: string; favorable: EffectDirection; }

const EFFECT_UNITS: readonly EffectUnit[] = ['points', 'percent', 'multiplier'];
const EFFECT_STACKING_ORDER: readonly EffectStacking[] = [
  'additive',
  'multiplicative',
  'best',
  'non-stackable',
];

function applyEffectGroup(
  value: number,
  effects: readonly StatEffect[],
  unit: EffectUnit,
  stacking: 'additive' | 'multiplicative',
): number {
  if (effects.length === 0) return value;
  if (unit === 'points') {
    const points = effects.reduce(
      (total, effect) => stacking === 'additive' ? total + effect.value : total * effect.value,
      stacking === 'additive' ? 0 : 1,
    );
    return value + points;
  }
  const factor = stacking === 'additive'
    ? unit === 'percent'
      ? 1 + effects.reduce((total, effect) => total + effect.value, 0) / 100
      : effects.reduce((total, effect) => total + effect.value, 0)
    : effects.reduce(
        (total, effect) => total * (unit === 'percent' ? 1 + effect.value / 100 : effect.value),
        1,
      );
  return value * factor;
}

function applyEffect(effect: StatEffect, value: number): number {
  if (effect.unit === 'points') return value + effect.value;
  if (effect.unit === 'percent') return value * (1 + effect.value / 100);
  return value * effect.value;
}

function stableNonStackableEffect(effects: readonly StatEffect[]): StatEffect | undefined {
  return [...effects].sort(
    (left, right) =>
      left.id.localeCompare(right.id) ||
      left.source.localeCompare(right.source) ||
      left.value - right.value,
  )[0];
}

/** Applies exact-target effects by unit (points, percent, multiplier), then clamps once. */
export function resolveEffectValue(
  base: number,
  target: EffectTargetRule,
  effects: readonly StatEffect[],
  bounds: { min?: number; max?: number } = {},
): number {
  let value = base;
  for (const unit of EFFECT_UNITS) {
    const matching = effects.filter(
      (effect) => effect.target === target.id && effect.unit === unit && Number.isFinite(effect.value),
    );
    for (const stacking of EFFECT_STACKING_ORDER) {
      const group = matching.filter((effect) => effect.stacking === stacking);
      if (stacking === 'additive') {
        value = applyEffectGroup(value, group, unit, stacking);
      } else if (stacking === 'multiplicative') {
        value = applyEffectGroup(value, group, unit, stacking);
      } else if (stacking === 'best' && group.length > 0) {
        const best = group.reduce((selected, candidate) => {
          const selectedValue = applyEffect(selected, value);
          const candidateValue = applyEffect(candidate, value);
          return target.favorable === 'higher'
            ? candidateValue > selectedValue ? candidate : selected
            : candidateValue < selectedValue ? candidate : selected;
        });
        value = applyEffect(best, value);
      } else if (stacking === 'non-stackable') {
        const selected = stableNonStackableEffect(group);
        if (selected !== undefined) value = applyEffect(selected, value);
      }
    }
  }
  return Math.min(bounds.max ?? Infinity, Math.max(bounds.min ?? -Infinity, Math.round(value)));
}
