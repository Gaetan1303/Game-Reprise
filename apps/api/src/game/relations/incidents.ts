import { pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';
import type { SocialContext } from './context.js';
import { applyRelationDelta } from './engine.js';
import type { SocialRelation } from './types.js';

/**
 * Résolution d'incident : la suspicion à 100 produit une réaction contextuelle
 * déterminée par la personnalité, le contexte et la relation — jamais un combat systématique.
 *
 * Ordre de décision (première règle qui s'applique) :
 *  1. tempérament retiré        → departure
 *  2. tempérament dénonciateur  → guard-call (lieu gardé) ou denunciation
 *  3. récidive (≥ 1 incident)   → refusal (privé) ou territorial-pressure
 *  4. établissement             → expulsion
 *  5. public gardé fréquenté    → witness-intervention
 *  6. sinon (village, privé)    → verbal-warning
 */
export type IncidentReaction =
  | 'verbal-warning'
  | 'refusal'
  | 'departure'
  | 'guard-call'
  | 'witness-intervention'
  | 'expulsion'
  | 'territorial-pressure'
  | 'denunciation';

export interface IncidentResolution {
  reaction: IncidentReaction;
  line: string;
  /** Ferme la session après résolution. */
  closesDialogue: boolean;
  /** Indique séparément si le PNJ quitte physiquement la scène. */
  npcLeaves: boolean;
  /** Le joueur est reconduit hors de l'établissement (expulsion) : à appliquer par l'appelant (navigation). */
  expelsPlayer?: boolean;
}

/** Réglages des réactions d'incident (un seul endroit pour équilibrer). */
export const INCIDENT_TUNING = {
  /** Public gardé : à partir de ce nombre de témoins, un passant s'interpose. */
  witnessInterventionMinWitnesses: 2,
  /** Confiance perdue auprès du PNJ quand un passant doit s'interposer. */
  witnessInterventionTrustLoss: 5,
  /** Pression de recherche ajoutée par la pression territoriale (plafond 4, comme la dénonciation). */
  territorialPressureHeat: 1,
  /** Jours pendant lesquels le PNJ refuse de parler : 1 = reste de la journée, 2 = aujourd'hui et demain. */
  refusalLockDays: 1,
  expulsionLockDays: 2,
} as const;

/** Nombre d'incidents déjà subis avec ce PNJ (journal relationnel persisté). */
export function priorIncidentCount(relation: SocialRelation): number {
  return relation.events.filter((event) => event.type === 'incident').length;
}

function lockNpc(state: GameState, relation: SocialRelation, days: number): void {
  relation.lockedUntilDay = Math.max(relation.lockedUntilDay ?? 0, state.day + days);
}

interface IncidentProfile {
  /** Tempéraments qui réagissent violemment ou par la dénonciation. */
  denouncers: readonly string[];
  /** Tempéraments prudents qui se retirent. */
  withdrawn: readonly string[];
}

const PROFILES: IncidentProfile = {
  denouncers: ['zealous', 'rigid', 'pious', 'dutiful'],
  withdrawn: ['cautious', 'timid', 'secretive'],
};

/**
 * Choisit la réaction selon la personnalité et les gardes du lieu. Une clôture
 * de dialogue ne signifie pas automatiquement que l'un des participants part.
 */
export function resolveIncident(state: GameState, relation: SocialRelation, context: SocialContext, npcName: string, temperament: string): IncidentResolution {
  const normalized = temperament.toLowerCase();
  const day = state.day;
  const record = (message: string): void => {
    pushCityLog(state.city, day, 'dialogue-incident', message, () => state.nextId());
  };

  if (PROFILES.withdrawn.some((tag) => normalized.includes(tag))) {
    record(`« ${npcName} » met fin à la conversation et s'éloigne.`);
    return { reaction: 'departure', line: `« ${npcName} » se lève et s'éloigne sans un mot.`, closesDialogue: true, npcLeaves: true };
  }

  if (PROFILES.denouncers.some((tag) => normalized.includes(tag))) {
    if (context.guardsPresent) {
      record(`Kaede est appelée après l'incident de dialogue avec « ${npcName} ».`);
      return { reaction: 'guard-call', line: `Kaede, la garde du Heaume Gris, est appelée.`, closesDialogue: true, npcLeaves: false };
    }
    state.searchHeat = Math.min(4, state.searchHeat + 1);
    record(`« ${npcName} » dénonce votre comportement : la pression sur vous augmente.`);
    return { reaction: 'denunciation', line: `« ${npcName} » dénonce votre comportement aux autorités.`, closesDialogue: true, npcLeaves: false };
  }

  // Récidive : l'avertissement ne suffit plus. Sans témoin (privé), le PNJ referme la porte ;
  // devant du monde, le quartier se met à parler de vous.
  if (priorIncidentCount(relation) > 0) {
    if (context.witnesses === 0) {
      lockNpc(state, relation, INCIDENT_TUNING.refusalLockDays);
      record(`« ${npcName} » refuse de poursuivre la conversation.`);
      return {
        reaction: 'refusal',
        line: `« ${npcName} » refuse d'en entendre davantage : « Nous n'avons plus rien à nous dire aujourd'hui. »`,
        closesDialogue: true,
        npcLeaves: false,
      };
    }
    state.searchHeat = Math.min(4, state.searchHeat + INCIDENT_TUNING.territorialPressureHeat);
    record(`« ${npcName} » fait savoir qu'il faut se méfier de vous : la pression sur vous augmente.`);
    return {
      reaction: 'territorial-pressure',
      line: `« ${npcName} » fait savoir aux gens du quartier qu'il faut se méfier de vous.`,
      closesDialogue: true,
      npcLeaves: false,
    };
  }

  // Établissement (contexte « à l'écart ») : le personnel vous reconduit à la porte.
  if (context.type === 'SEMI_PRIVATE') {
    lockNpc(state, relation, INCIDENT_TUNING.expulsionLockDays);
    record(`« ${npcName} » vous fait reconduire hors de l'établissement.`);
    return {
      reaction: 'expulsion',
      line: `« ${npcName} » fait signe au personnel : on vous reconduit dehors.`,
      closesDialogue: true,
      npcLeaves: false,
      expelsPlayer: true,
    };
  }

  // Public gardé et fréquenté : un passant s'interpose (pas dans un village, où personne n'organise la garde).
  if (context.guardsPresent && context.witnesses >= INCIDENT_TUNING.witnessInterventionMinWitnesses) {
    applyRelationDelta(state, relation.subjectId, relation.targetId, {
      dimension: 'trust',
      delta: -INCIDENT_TUNING.witnessInterventionTrustLoss,
      reason: 'intervention d\'un témoin',
    });
    record(`Un passant s'interpose entre vous et « ${npcName} ».`);
    return {
      reaction: 'witness-intervention',
      line: `Un passant s'interpose entre vous et « ${npcName} » : « Laissez-le tranquille. »`,
      closesDialogue: true,
      npcLeaves: false,
    };
  }

  record(`« ${npcName} » met en garde contre votre comportement.`);
  return {
    reaction: 'verbal-warning',
    line: `« ${npcName} » vous met en garde : « Attention à vos manières. »`,
    closesDialogue: false,
    npcLeaves: false,
  };
}
