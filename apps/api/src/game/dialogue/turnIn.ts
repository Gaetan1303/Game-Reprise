import { buildTurnIn, turnInSpeakerName, type TurnInContext } from '../../../../../packages/content/src/city/receptionistTurnIn.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import { applyRelationDelta, recordInteraction } from '../relations/engine.js';
import type { RelationDimension } from '../relations/types.js';
import type { GameState } from '../state/types.js';
import {
  appendLine,
  closeDialogue,
  openDialogue,
  sessionRelation,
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

/** Ouvre (en pause) la conversation de remise ; `null` si une conversation est déjà active. */
export function openTurnInDialogue(
  state: GameState,
  contractId: string,
  context: TurnInContext,
  locationId: string,
  roll: number,
): DialogueSession | null {
  if (state.dialogue?.status === 'ACTIVE') return null;
  const scene = buildTurnIn(contractId, context, roll);
  const [first, ...rest] = scene.lines;
  if (first === undefined) return null;
  const session = openDialogue(state, TURN_IN_NPC_ID, locationId, first.text);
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
  session.status = 'SUSPENDED';
  return session;
}

/** Une remise attend d'être jouée avec la Réceptionniste. */
export function pendingTurnIn(state: GameState): boolean {
  const session = state.dialogue;
  return session !== undefined && session !== null && session.status === 'SUSPENDED' &&
    session.targetNpcId === TURN_IN_NPC_ID && (session.turnIn?.choices.length ?? 0) > 0;
}

/** Reprend la conversation de remise en attente (courante ou dans la file). */
export function resumeTurnIn(state: GameState): DialogueSession | null {
  if (pendingTurnIn(state)) {
    const session = state.dialogue!;
    session.status = 'ACTIVE';
    return session;
  }
  const current = state.dialogue ?? null;
  if (current !== null && current.status === 'ACTIVE') return null;
  const queue = state.dialogueQueue ?? [];
  const index = queue.findIndex((queued) =>
    queued.targetNpcId === TURN_IN_NPC_ID && (queued.turnIn?.choices.length ?? 0) > 0);
  if (index === -1) return null;
  const [session] = queue.splice(index, 1);
  // La session suspendue écartée retourne dans la file : rien n'est écrasé.
  if (current !== null && current.status === 'SUSPENDED') {
    state.dialogueQueue ??= [];
    if (!state.dialogueQueue.some((queued) => queued.dialogueId === current.dialogueId)) {
      state.dialogueQueue.push(current);
    }
  }
  session.status = 'ACTIVE';
  state.dialogue = session;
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
  closeDialogue(session);
  return { line: reply?.text ?? '', incidentTriggered: false };
}
