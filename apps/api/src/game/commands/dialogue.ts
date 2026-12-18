import { executeDialogueAction, openDialogueSession } from '../dialogue/engine.js';
import { currentDialogue, closeDialogue } from '../dialogue/state.js';
import { suspendOpenTurnIn } from '../dialogue/turnIn.js';
import { dialogueDto, dialogueDtoOrThrow } from '../dialogue/dto.js';
import type { GameState } from '../state/types.js';

/**
 * Commandes de dialogue Visual Novel (conventions du dépôt : gestionnaires
 * purs enregistrés dans le registre global, résultat = DTO léger).
 */

export function startDialogueCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const session = openDialogueSession(state, payload.npcId);
  return { dialogue: dialogueDto(state, session) };
}

export function dialogueActionCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const outcome = executeDialogueAction(state, payload);
  return { dialogue: dialogueDtoOrThrow(state), line: outcome.line, ...(outcome.actionScene ? { actionScene: outcome.actionScene } : {}) };
}

export function dialogueChoiceCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  // Les choix conversationnels sont des actions sociales à coût nul ; l'id
  // de choix est traité comme un actionId du catalogue.
  const outcome = executeDialogueAction(state, payload);
  return { dialogue: dialogueDtoOrThrow(state), line: outcome.line, ...(outcome.actionScene ? { actionScene: outcome.actionScene } : {}) };
}

export function endDialogueCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const session = currentDialogue(state);
  if (session === null) {
    return { dialogue: null, line: 'Aucune conversation en cours.' };
  }
  if (typeof payload.dialogueId === 'string' && payload.dialogueId !== session.dialogueId) {
    throw new Error('Session de dialogue inconnue.');
  }
  if (!suspendOpenTurnIn(state, session)) closeDialogue(state, session);
  const presented = currentDialogue(state);
  return {
    dialogue: presented === null ? null : dialogueDto(state, presented),
    line: 'Conversation terminée.',
  };
}
