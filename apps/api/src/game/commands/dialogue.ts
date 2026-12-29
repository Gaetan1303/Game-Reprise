import { executeDialogueAction, openDialogueSession } from '../dialogue/engine.js';
import { currentDialogue, closeDialogue } from '../dialogue/state.js';
import { suspendOpenTurnIn } from '../dialogue/turnIn.js';
import { dialogueDto } from '../dialogue/dto.js';
import type { GameState } from '../state/types.js';
import { startUrbanBattle } from '../urban/combat.js';
import { runInTransaction } from '../state/rollback.js';

/**
 * Commandes de dialogue Visual Novel (conventions du dépôt : gestionnaires
 * purs enregistrés dans le registre global, résultat = DTO léger).
 */

export function startDialogueCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const session = openDialogueSession(state, payload.npcId);
    return { dialogue: dialogueDto(state, session) };
  });
}

export function dialogueActionCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  if (payload.actionId === 'attack') {
    const session = currentDialogue(state);
    if (!session || session.dialogueId !== payload.dialogueId || session.revision !== payload.revision || session.status !== 'ACTIVE') throw new Error('Dialogue obsolète.');
    runInTransaction(state, () => startUrbanBattle(state, session.targetNpcId, 'hostile-dialogue'));
    return { dialogue: null, line: 'Le dialogue bascule en combat.' };
  }
  const outcome = runInTransaction(state, () => executeDialogueAction(state, payload));
  if (state.urbanBattle) return { dialogue: null, line: outcome.line };
  const presented = currentDialogue(state);
  return { dialogue: presented === null ? null : dialogueDto(state, presented), line: outcome.line,
    ...(outcome.actionScene ? { actionScene: outcome.actionScene } : {}) };
}

export function dialogueChoiceCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  // Les choix conversationnels sont des actions sociales à coût nul ; l'id
  // de choix est traité comme un actionId du catalogue.
  const outcome = runInTransaction(state, () => executeDialogueAction(state, payload));
  const presented = currentDialogue(state);
  return { dialogue: presented === null ? null : dialogueDto(state, presented), line: outcome.line,
    ...(outcome.actionScene ? { actionScene: outcome.actionScene } : {}) };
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
