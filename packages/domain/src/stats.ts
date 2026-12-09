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
/** Applies flat effects, then percentages/multipliers, then bounds, exactly once. */
export function resolveEffectValue(base: number, effects: readonly StatEffect[], bounds: { min?: number; max?: number } = {}): number {
  const applicable = effects.filter((effect) => Number.isFinite(effect.value));
  const select = (stacking: EffectStacking) => {
    const entries = applicable.filter((effect) => effect.stacking === stacking);
    return stacking === 'best' || stacking === 'non-stackable' ? (entries.length === 0 ? [] : [entries.reduce((best, entry) => Math.abs(entry.value) > Math.abs(best.value) ? entry : best)]) : entries;
  };
  const flat = [...select('additive'), ...select('best'), ...select('non-stackable')].filter((effect) => effect.unit === 'points').reduce((value, effect) => value + effect.value, base);
  const percent = applicable.filter((effect) => effect.unit === 'percent').reduce((value, effect) => value * (1 + effect.value / 100), flat);
  const multiplied = applicable.filter((effect) => effect.unit === 'multiplier').reduce((value, effect) => value * effect.value, percent);
  return Math.min(bounds.max ?? Infinity, Math.max(bounds.min ?? -Infinity, Math.round(multiplied)));
}
