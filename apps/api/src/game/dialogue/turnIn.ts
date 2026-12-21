import { buildTurnIn, turnInSpeakerName, type TurnInContext } from '../../../../../packages/content/src/city/receptionistTurnIn.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import { applyRelationDelta, recordInteraction } from '../relations/engine.js';
import type { RelationDimension } from '../relations/types.js';
import type { GameState } from '../state/types.js';
import { npcRemovedFromCity } from '../world/navigation.js';
import { runInTransaction } from '../state/rollback.js';
import {
  appendLine,
  activateDialogue,
  closeDialogue,
  createDialogueSession,
  queueDialogue,
  sessionRelation,
  suspendDialogue,
  touchDialogue,
  type DialogueSession,
  type DialogueTurnInLine,
} from './state.js';

/**
 * Conversation de remise d'un contrat avec la Réceptionniste.
 *
 * Le moteur du monde (world/activities.ts) ouvre une session SUSPENDED : elle ne
 * bloque aucune autre conversation. Parler à la Réceptionniste la reprend
 * (openDialogueSession) ; les choix proposés sont des actions `turnin:<id>`
 * traitées par executeDialogueAction, un seul choix par remise.
 */

export const TURN_IN_PREFIX = 'turnin:';
export const TURN_IN_NPC_ID = 'receptionist';

const DIMENSION_OF: Readonly<Record<'trust' | 'affinity' | 'knowledge', RelationDimension>> = {
  trust: 'trust',
  affinity: 'affinity',
  knowledge: 'familiarity',
};

function speakerName(state: GameState, speaker: DialogueTurnInLine['speaker']): string {
  return turnInSpeakerName(
    speaker,
    npcDefinitionById(TURN_IN_NPC_ID)?.name ?? 'Réceptionniste',
    state.player.name,
  );
}

/** Ouvre (en pause) la conversation de remise, en file si une conversation est active. */
export function openTurnInDialogue(
  state: GameState,
  contractId: string,
  context: TurnInContext,
  locationId: string,
  roll: number,
): DialogueSession | null {
  const scene = buildTurnIn(contractId, context, roll);
  const [first, ...rest] = scene.lines;
  if (first === undefined) return null;
  const present = !npcRemovedFromCity(state, TURN_IN_NPC_ID);
  const session = createDialogueSession(state, TURN_IN_NPC_ID, locationId, first.text, present);
  session.history[0]!.speaker = speakerName(state, first.speaker);
  for (const line of rest) appendLine(state, session, speakerName(state, line.speaker), line.text);
  session.currentNodeId = 'turn-in';
  session.turnIn = {
    contractId,
    choices: scene.choices.map((choice) => ({
      id: choice.id,
      label: choice.label,
      effects: { ...choice.effects },
      lines: choice.lines.map((line) => ({ speaker: line.speaker, text: line.text })),
    })),
    // Les adieux ne sont pas dans la scène d'ouverture : ils suivent le choix.
    farewell: scene.farewell.map((line) => ({ speaker: line.speaker, text: line.text })),
  };
  if (pendingTurnIn(state)) {
    // Keep the already pending remise current; newer remises go behind it.
    queueDialogue(state, session);
  } else {
    suspendDialogue(state, session);
  }
  return session;
}

export function firstPendingTurnIn(state: GameState) {
  return [state.dialogue, ...(state.dialogueQueue ?? [])].find(session =>
    session?.status === 'SUSPENDED' && session.targetNpcId === TURN_IN_NPC_ID && session.turnIn?.choices.length);
}

export function pendingTurnIn(state: GameState): boolean {
  return !!firstPendingTurnIn(state);
}

/** Le comptoir reprend les textes déjà tirés, sans activer de session sociale. */
export function counterScene(state: GameState) {
  if (!npcRemovedFromCity(state, TURN_IN_NPC_ID)) return;
  const session = firstPendingTurnIn(state);
  if (!session?.turnIn) return;
  const name = speakerName(state, 'receptionist');
  return {
    contractId: session.turnIn.contractId,
    dialogueId: session.dialogueId,
    lines: session.history.map(({ speaker, text }) => ({
      speaker: speaker === name ? 'Comptoir' : speaker, text,
    })),
    choices: session.turnIn.choices.map(({ id, label }) => ({ id, label })),
  };
}

export function finishCounterScene(state: GameState, dialogueId: string, choiceId: string): string {
  const session = firstPendingTurnIn(state);
  const choice = session?.turnIn?.choices.find(entry => entry.id === choiceId);
  if (!session?.turnIn || session.dialogueId !== dialogueId || !choice ||
      !npcRemovedFromCity(state, TURN_IN_NPC_ID)) throw new Error('Ce rapport n’est plus disponible.');
  const reply = [...choice.lines, ...(session.turnIn.farewell ?? [])].map(line => {
    const speaker = turnInSpeakerName(line.speaker, 'Comptoir', state.player.name);
    return speaker === 'narration' ? line.text : speaker + ' — ' + line.text;
  });
  state.dialogueQueue = state.dialogueQueue?.filter(entry => entry.dialogueId !== dialogueId) ?? [];
  session.turnIn = null;
  closeDialogue(state, session);
  return reply.join(' ');
}

/** Ferme visuellement la conversation tout en conservant une remise ouverte. */
export function suspendOpenTurnIn(state: GameState, session: DialogueSession): boolean {
  if ((session.turnIn?.choices.length ?? 0) === 0) return false;
  suspendDialogue(state, session);
  return true;
}

/** Reprend la conversation de remise en attente (courante ou dans la file). */
export function resumeTurnIn(state: GameState): DialogueSession | null {
  if (state.dialogue?.status === 'ACTIVE' || npcRemovedFromCity(state, TURN_IN_NPC_ID)) return null;
  const session = firstPendingTurnIn(state);
  if (!session) return null;
  if (session !== state.dialogue) state.dialogueQueue = state.dialogueQueue?.filter(entry => entry !== session);
  activateDialogue(state, session);
  return session;
}

export function turnInActions(session: DialogueSession): DialogueActionDto[] {
  return (session.turnIn?.choices ?? []).map((choice) => ({
    id: `${TURN_IN_PREFIX}${choice.id}`,
    label: choice.label,
    category: 'social',
    cost: 'Gratuit',
    minutes: 0,
    chance: null,
    enabled: true,
    disabledReason: '',
    requiresConfirmation: false,
  }));
}

export function applyTurnInChoice(state: GameState, session: DialogueSession, actionId: string): { line: string; incidentTriggered: boolean } {
  return runInTransaction(state, () => applyTurnInChoiceUnsafe(state, session, actionId));
}

function applyTurnInChoiceUnsafe(state: GameState, session: DialogueSession, actionId: string): { line: string; incidentTriggered: boolean } {
  const choiceId = actionId.slice(TURN_IN_PREFIX.length);
  const choice = session.turnIn?.choices.find((entry) => entry.id === choiceId);
  if (choice === undefined) throw new Error('Ce choix n’est plus disponible.');
  for (const [key, delta] of Object.entries(choice.effects) as [keyof typeof DIMENSION_OF, number][]) {
    if (delta) applyRelationDelta(state, 'you', session.targetCharacterId, { dimension: DIMENSION_OF[key], delta, reason: 'remise de contrat' });
  }
  for (const line of choice.lines) appendLine(state, session, speakerName(state, line.speaker), line.text);
  recordInteraction(state, sessionRelation(state, session), 'conversation', `Remise de contrat : ${choice.label}.`, () => state.nextId());
  // Les adieux viennent APRÈS le choix, puis la conversation se clôt d'elle-même.
  for (const line of session.turnIn?.farewell ?? []) {
    appendLine(state, session, speakerName(state, line.speaker), line.text);
  }
  const reply = [...choice.lines].reverse().find((line) => line.speaker === 'receptionist') ?? choice.lines.at(-1);
  session.turnIn = null;
  touchDialogue(state, session);
  closeDialogue(state, session);
  return { line: reply?.text ?? '', incidentTriggered: false };
}
