export type EffectKind = 'attack' | 'defense' | 'speed' | 'damage_over_time';
export type Stacking = 'refresh' | 'add' | 'ignore';

export interface Effect {
  kind: EffectKind;
  magnitude: number;
  endsAt: number;
  stacking: Stacking;
}

export function statOf(
  base: number,
  kind: EffectKind,
  effects: readonly Effect[],
  now: number,
): number {
  return effects
    .filter((effect) => effect.kind === kind && effect.endsAt > now)
    .reduce((stat, effect) => stat * effect.magnitude, base);
}

export function applyEffect(effects: readonly Effect[], incoming: Effect): Effect[] {
  const existingIndex = effects.findIndex((effect) => effect.kind === incoming.kind);
  if (existingIndex < 0) {
    return [...effects, incoming];
  }

  if (incoming.stacking === 'ignore') {
    return [...effects];
  }

  const result = [...effects];
  const existing = result[existingIndex]!;
  result[existingIndex] =
    incoming.stacking === 'refresh'
      ? incoming
      : {
          ...incoming,
          magnitude: existing.magnitude + incoming.magnitude,
          endsAt: Math.max(existing.endsAt, incoming.endsAt),
        };
  return result;
}
