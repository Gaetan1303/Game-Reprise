/**
 * Contextes sociaux des dialogues : visibilité, témoins, gardes.
 * La conversation démarre dans le contexte réel du lieu ; le privé est une
 * transition métier (tête-à-tête accepté), jamais un simple drapeau frontend.
 */

export type SocialContextType = 'PUBLIC' | 'SEMI_PRIVATE' | 'PRIVATE';

export interface SocialContext {
  id: string;
  type: SocialContextType;
  label: string;
  /** Modificateur de la suspicion publique générée (multiplicateur). */
  publicSuspicionMultiplier: number;
  /** Modificateur des probabilités sociales (somme bornée). */
  socialChanceModifier: number;
  /** Témoin présents par défaut (0 en privé réel). */
  witnesses: number;
  guardsPresent: boolean;
}

export const SOCIAL_CONTEXTS: Readonly<Record<SocialContextType, SocialContext>> = {
  PUBLIC: {
    id: 'PUBLIC',
    type: 'PUBLIC',
    label: 'Public',
    publicSuspicionMultiplier: 1,
    socialChanceModifier: 0,
    witnesses: 3,
    guardsPresent: true,
  },
  SEMI_PRIVATE: {
    id: 'SEMI_PRIVATE',
    type: 'SEMI_PRIVATE',
    label: 'À l’écart',
    publicSuspicionMultiplier: 0.5,
    socialChanceModifier: 0,
    witnesses: 1,
    guardsPresent: false,
  },
  PRIVATE: {
    id: 'PRIVATE',
    type: 'PRIVATE',
    label: 'Privé',
    publicSuspicionMultiplier: 0,
    socialChanceModifier: 5,
    witnesses: 0,
    guardsPresent: false,
  },
};

/** Contexte réel de départ selon le lieu (carte du monde existante). */
export function contextForLocation(locationId: string): SocialContext {
  switch (locationId) {
    case 'tavern':
      return SOCIAL_CONTEXTS.SEMI_PRIVATE;
    case 'arcane-emporium':
    case 'adventurers-guild':
      return SOCIAL_CONTEXTS.SEMI_PRIVATE;
    case 'player-domain':
      return SOCIAL_CONTEXTS.PRIVATE;
    case 'npc-home':
    case 'private-room':
    case 'private-meeting':
    case 'dark-alley':
      return SOCIAL_CONTEXTS.PRIVATE;
    default:
      return SOCIAL_CONTEXTS.PUBLIC;
  }
}
