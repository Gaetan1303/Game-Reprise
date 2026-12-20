import type { SocialContext } from './context.js';
import type { SocialRelation } from './types.js';

/**
 * Coefficients centralisés des probabilités sociales (§14).
 * Toutes les valeurs sont configurables ici ; le frontend n'affiche que
 * l'estimation fournie par le moteur.
 */
export const SOCIAL_TUNING = {
  /** Chances de base par catégorie d'action. */
  base: {
    greet: 1,
    discuss: 0.85,
    seduce: 0.35,
    gift: 0.8,
    privateMeeting: 0.45,
    apologize: 0.6,
  } as Record<string, number>,
  /** Poids des dimensions relationnelles (0..100 → points de chance). */
  weights: {
    affinity: 0.0012,
    trust: 0.0018,
    respect: 0.0008,
    attraction: 0.0016,
    fear: -0.0006,
    suspicion: -0.0022,
    familiarity: 0.0012,
    hostility: -0.0028,
  } as Record<string, number>,
  /** Bonus de familiarité après un certain nombre de rencontres. */
  encounterBonusPer5: 0.02,
  encounterBonusCap: 0.1,
  /** Pénalité par répétition le même jour (anti-farming, cadeaux compris). */
  repeatPenaltySameDay: 0.15,
  /** Amplitude maximale des modificateurs cumulés (tout sauf la chance de base), appliquée dans `socialOdds`. */
  totalCap: 0.35,
  /** Impact relationnel par action (réussite / échec). */
  successImpact: {
    greet: { familiarity: 12, trust: 4 },
    discuss: { familiarity: 8, trust: 3, affinity: 2 },
    seduce: { attraction: 10, affinity: 5 },
    gift: { trust: 6, affinity: 6, familiarity: 4 },
    privateMeeting: { trust: 8, familiarity: 6 },
    apologize: { affinity: 8, hostility: -10, suspicion: -6 },
  } as Record<string, Record<string, number>>,
  failureImpact: {
    greet: { familiarity: 2 },
    discuss: { familiarity: 1, suspicion: 2 },
    seduce: { attraction: -6, affinity: -4, suspicion: 8 },
    gift: { suspicion: 4 },
    privateMeeting: { trust: -4, suspicion: 6 },
    apologize: { hostility: 2 },
  } as Record<string, Record<string, number>>,
} as const;

export interface SocialOddsInput {
  actionId: string;
  relation: SocialRelation;
  context: SocialContext;
  /** Nombre de fois où l'action a déjà été tentée aujourd'hui. */
  attemptsToday: number;
  /** Bonus de talents/pouvoirs (négatif ou positif), fourni par les systèmes existants. */
  talentModifier?: number;
}

export interface SocialOdds {
  chance: number;
  factors: { base: number; relation: number; context: number; repetition: number; talent: number };
}

/** Probabilité sociale déterministe : somme pondérée plafonnée, jamais affinée côté frontend. */
export function socialOdds(input: SocialOddsInput): SocialOdds {
  const base = SOCIAL_TUNING.base[input.actionId] ?? 0.5;
  let relationShift = 0;
  for (const [dimension, weight] of Object.entries(SOCIAL_TUNING.weights)) {
    const value = (input.relation as unknown as Record<string, number>)[dimension] ?? 0;
    relationShift += value * weight;
  }
  const contextShift = input.context.socialChanceModifier / 100;
  const encounterBonus = Math.min(
    SOCIAL_TUNING.encounterBonusCap,
    Math.floor(input.relation.encounterCount / 5) * SOCIAL_TUNING.encounterBonusPer5,
  );
  const repetition = input.attemptsToday > 0 ? -SOCIAL_TUNING.repeatPenaltySameDay * input.attemptsToday : 0;
  const talent = input.talentModifier ?? 0;
  const modifiers = relationShift + contextShift + encounterBonus + repetition + talent;
  const cappedModifiers = Math.max(-SOCIAL_TUNING.totalCap, Math.min(SOCIAL_TUNING.totalCap, modifiers));
  const total = base + cappedModifiers;
  const chance = Math.max(0.05, Math.min(0.95, total));
  return {
    chance,
    factors: { base, relation: relationShift, context: contextShift, repetition: repetition + encounterBonus, talent },
  };
}

/** Applique l'impact relationnel d'une issue (réussite ou échec) aux dimensions. */
export function relationImpactFor(actionId: string, success: boolean): Record<string, number> {
  const table = success ? SOCIAL_TUNING.successImpact : SOCIAL_TUNING.failureImpact;
  return { ...(table[actionId] ?? {}) };
}
