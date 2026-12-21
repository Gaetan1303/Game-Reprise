import { pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';
import type { SocialContext } from './context.js';
import type { SocialRelation } from './types.js';

export type IncidentReaction = 'attack' | 'guard-call';

export interface IncidentResolution {
  reaction: IncidentReaction;
  line: string;
  closesDialogue: boolean;
  npcLeaves: boolean;
  expelsPlayer?: boolean;
}

/** Kept exported for save and UI consumers that share incident tuning. */
export const INCIDENT_TUNING = {
  witnessInterventionMinWitnesses: 2,
  witnessInterventionTrustLoss: 5,
  territorialPressureHeat: 1,
  refusalLockDays: 1,
  expulsionLockDays: 2,
} as const;

export function priorIncidentCount(relation: SocialRelation): number {
  return relation.events.filter((event) => event.type === 'incident').length;
}

/** At 100 suspicion, a guarded public scene calls the guards; elsewhere the NPC attacks. */
export function resolveIncident(
  state: GameState,
  _relation: SocialRelation,
  context: SocialContext,
  npcName: string,
  _temperament: string,
): IncidentResolution {
  void _temperament;
  const reaction: IncidentReaction = context.guardsPresent ? 'guard-call' : 'attack';
  const line = reaction === 'guard-call'
    ? `« ${npcName} » appelle la garde !`
    : `« ${npcName} » passe à l'attaque !`;
  pushCityLog(state.city, state.day, 'dialogue-incident', line, () => state.nextId());
  return { reaction, line, closesDialogue: true, npcLeaves: false };
}
