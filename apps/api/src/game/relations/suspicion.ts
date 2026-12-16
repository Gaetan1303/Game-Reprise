import type { SocialRelation } from './types.js';

/**
 * Paliers de suspicion sociale (personnelle) ; seuils configurables.
 * Un franchissement ne déclenche l'événement qu'une fois (`suspicionTierCrossed`).
 */
export const SUSPICION_TIERS: readonly { id: number; label: string; min: number }[] = [
  { id: 0, label: 'Normal', min: 0 },
  { id: 1, label: 'Intrigué', min: 20 },
  { id: 2, label: 'Méfiant', min: 40 },
  { id: 3, label: 'Sur ses gardes', min: 60 },
  { id: 4, label: 'Alarmé', min: 80 },
  { id: 5, label: 'Incident', min: 100 },
];

export function suspicionTierIndex(value: number): number {
  let index = 0;
  for (let i = 0; i < SUSPICION_TIERS.length; i += 1) {
    if (value >= SUSPICION_TIERS[i].min) index = i;
  }
  return index;
}

export function suspicionTierLabel(value: number): string {
  return SUSPICION_TIERS[suspicionTierIndex(value)].label;
}

/**
 * Détecte un franchissement de palier ; retourne `null` si aucun nouveau palier
 * n'est atteint (le même palier ne déclenche jamais deux fois l'événement).
 */
export function detectSuspicionTierCrossing(relation: SocialRelation): { index: number; label: string; escalated: boolean } | null {
  const current = suspicionTierIndex(relation.suspicion);
  if (current <= relation.suspicionTierCrossed) return null;
  relation.suspicionTierCrossed = current;
  return {
    index: current,
    label: SUSPICION_TIERS[current].label,
    escalated: current === SUSPICION_TIERS.length - 1,
  };
}

/** La suspicion s'apaise lentement quand la situation est calme (par jour écoulé). */
export function relaxSuspicion(relation: SocialRelation, daysElapsed: number): void {
  if (daysElapsed <= 0) return;
  const decayPerDay = 4;
  relation.suspicion = Math.max(0, relation.suspicion - Math.min(daysElapsed * decayPerDay, relation.suspicion));
  const current = suspicionTierIndex(relation.suspicion);
  if (current < relation.suspicionTierCrossed) {
    relation.suspicionTierCrossed = current;
  }
}
