import { pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';
import type { SocialContext } from './context.js';
import type { SocialRelation } from './types.js';

/**
 * Résolution d'incident : la suspicion à 100 produit une réaction contextuelle
 * déterminée par la personnalité, le contexte et la relation — jamais un combat systématique.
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
 * Choisit la réaction : la personnalité du PNJ domine, le contexte module.
 * Les PNJ d'Église et de garde dénoncent plus volontiers ; un PNJ prudent part ;
 * défaut : avertissement puis expulsion du lieu public.
 */
export function resolveIncident(state: GameState, relation: SocialRelation, context: SocialContext, npcName: string, temperament: string): IncidentResolution {
  const normalized = temperament.toLowerCase();
  const day = state.day;
  const record = (message: string): void => {
    pushCityLog(state.city, day, 'dialogue-incident', message, () => state.nextId());
  };

  if (context.guardsPresent) {
    record(`Kaede est appelée après l'incident de dialogue avec « ${npcName} ».`);
    return { reaction: 'guard-call', line: `Kaede, la garde du Heaume Gris, est appelée. Vous devez quitter les lieux.`, closesDialogue: true };
  }

  if (PROFILES.denouncers.some((tag) => normalized.includes(tag))) {
    state.searchHeat = Math.min(4, state.searchHeat + 1);
    record(`« ${npcName} » dénonce votre comportement : la pression sur vous augmente.`);
    return { reaction: 'denunciation', line: `« ${npcName} » dénonce votre comportement aux autorités.`, closesDialogue: true };
  }

  if (PROFILES.withdrawn.some((tag) => normalized.includes(tag))) {
    record(`« ${npcName} » met fin à la conversation et s'éloigne.`);
    return { reaction: 'departure', line: `« ${npcName} » se lève et s'éloigne sans un mot.`, closesDialogue: true };
  }

  if (context.type === 'PUBLIC' && context.witnesses > 2) {
    record(`Incident de dialogue avec « ${npcName} » : l'entourage s'agace, la pression urbaine monte.`);
    state.searchHeat = Math.min(4, state.searchHeat + 1);
    return { reaction: 'expulsion', line: 'L’entourage s’énerve : on vous invite à partir.', closesDialogue: true };
  }

  record(`« ${npcName} » met en garde contre votre comportement.`);
  return {
    reaction: 'verbal-warning',
    line: `« ${npcName} » vous met en garde : « Attention à vos manières. »`,
    closesDialogue: false,
  };
}
