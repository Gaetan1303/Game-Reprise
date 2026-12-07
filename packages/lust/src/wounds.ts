export type WoundZone = 'arm' | 'leg' | 'flank' | 'chest' | 'head' | 'gut';
export type WoundSeverity = 'graze' | 'deep' | 'gore';

export const MAX_WOUNDS = 4;
export const ZONES: readonly WoundZone[] = ['arm', 'leg', 'flank', 'chest', 'head', 'gut'];

export const ZONE_LABELS: Readonly<Record<WoundZone, string>> = {
  arm: 'au bras',
  leg: 'à la cuisse',
  flank: 'au flanc',
  chest: 'à la poitrine',
  head: 'au crâne',
  gut: 'au ventre',
};

export interface Wound {
  readonly zone: WoundZone;
  readonly severity: WoundSeverity;
  readonly bleedPerTick: number;
}

export function severityFor(overkill: number, maxHp: number): WoundSeverity {
  const ratio = maxHp > 0 ? Math.max(0, overkill) / maxHp : 0;
  if (ratio >= 0.5) return 'gore';
  if (ratio >= 0.2) return 'deep';
  return 'graze';
}

export function bleedFor(severity: WoundSeverity): number {
  return severity === 'gore' ? 2 : severity === 'deep' ? 1 : 0;
}

export function woundFor(overkill: number, maxHp: number, roll: number): Wound {
  const severity = severityFor(overkill, maxHp);
  const zone = ZONES[Math.min(ZONES.length - 1, Math.floor(clamp01(roll) * ZONES.length))]!;
  return { zone, severity, bleedPerTick: bleedFor(severity) };
}

export function totalBleed(wounds: readonly Wound[]): number {
  return wounds.reduce((total, wound) => total + wound.bleedPerTick, 0);
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}
