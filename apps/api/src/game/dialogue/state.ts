import type { GameState } from '../state/types.js';
import { ensureRelations, getRelation, ensureRelation } from '../relations/engine.js';
import { contextForLocation, SOCIAL_CONTEXTS, type SocialContextType } from '../relations/context.js';
import { recordEncounter } from '../relations/engine.js';
import { WORLD_PLACES } from '../../../../../packages/content/src/worldMap.js';

/** Session de dialogue Visual Novel ; indépendante de la page affichée. */

export type DialogueStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

export interface DialogueHistoryEntry {
  id: string;
  speaker: string;
  text: string;
  day: number;
  minute: number;
}

export interface DialogueEffect {
  id: string;
  type: 'hypnosis' | 'mood' | 'context';
  description: string;
  expiresDay: number | null;
  expiresTick: number | null;
}

export interface DialogueTurnInLine {
  speaker: 'receptionist' | 'you' | 'narration';
  text: string;
}

export interface DialogueTurnInChoice {
  id: string;
  label: string;
  /** Deltas de relation : `knowledge` alimente la familiarité. */
  effects: { trust?: number; affinity?: number; knowledge?: number };
  lines: DialogueTurnInLine[];
}

/** Choix offerts après la remise d'un contrat (un seul est pris). */
export interface DialogueTurnIn {
  contractId: string;
  choices: DialogueTurnInChoice[];
  /** Adieux joués après le choix, avant la clôture de la conversation. */
  farewell?: DialogueTurnInLine[];
}

export interface DialogueSession {
  dialogueId: string;
  playerCharacterId: string;
  targetCharacterId: string;
  targetNpcId: string;
  locationId: string;
  contextType: SocialContextType;
  currentNodeId: string;
  revision: number;
  startedDay: number;
  startedMinute: number;
  lastActionDay: number;
  lastActionMinute: number;
  history: DialogueHistoryEntry[];
  effects: DialogueEffect[];
  /** Tentatives d'actions aujourd'hui (anti-farming, pénalité de répétition). */
  attemptsToday: Record<string, number>;
  attemptsDay: number;
  pendingIncident: { line: string; closesDialogue: boolean } | null;
  /** Conversation de remise de contrat : choix encore disponibles. */
  turnIn?: DialogueTurnIn | null;
  status: DialogueStatus;
}

/** Session courante ; une seule conversation à la fois (You ne peut être qu'à un endroit). */
export function currentDialogue(state: GameState): DialogueSession | null {
  return state.dialogue ?? null;
}

export function openDialogue(
  state: GameState,
  targetNpcId: string,
  locationId: string,
  openingText: string,
): DialogueSession {
  const existing = state.dialogue ?? null;
  if (existing !== null && existing.status === 'ACTIVE') {
    throw new Error('Une conversation est déjà en cours. Terminez-la avant d’en ouvrir une autre.');
  }
  if (existing !== null && existing.status === 'SUSPENDED') {
    queueDialogueFront(state, existing);
  }
  const session = createDialogueSession(state, targetNpcId, locationId, openingText);
  activateDialogue(state, session);
  return session;
}

export function createDialogueSession(
  state: GameState,
  targetNpcId: string,
  locationId: string,
  openingText: string,
  encounter = true,
): DialogueSession {
  const context = contextForLocation(locationId);
  const session: DialogueSession = {
    dialogueId: state.nextId(),
    playerCharacterId: 'you',
    targetCharacterId: `npc-${targetNpcId}`,
    targetNpcId,
    locationId,
    contextType: context.type,
    currentNodeId: 'opening',
    revision: 1,
    startedDay: state.day,
    startedMinute: state.city?.minuteOfDay ?? 0,
    lastActionDay: state.day,
    lastActionMinute: state.city?.minuteOfDay ?? 0,
    history: [],
    effects: [],
    attemptsToday: {},
    attemptsDay: state.day,
    pendingIncident: null,
    status: 'ACTIVE',
  };
  session.history.push({
    id: state.nextId(),
    speaker: 'narration',
    text: openingText,
    day: state.day,
    minute: state.city?.minuteOfDay ?? 0,
  });
  if (encounter) {
    ensureRelation(state, 'you', session.targetCharacterId);
    recordEncounter(state, 'you', session.targetCharacterId, `Rencontre dans ${locationId}.`, () => state.nextId());
  }
  return session;
}

export function touchDialogue(state: GameState, session: DialogueSession): void {
  session.revision += 1;
  session.lastActionDay = state.day;
  session.lastActionMinute = state.city?.minuteOfDay ?? 0;
  if (session.attemptsDay !== state.day) {
    session.attemptsDay = state.day;
    session.attemptsToday = {};
  }
}

export function attemptsOf(session: DialogueSession, actionId: string): number {
  return session.attemptsToday[actionId] ?? 0;
}

export function countAttempt(session: DialogueSession, actionId: string): void {
  session.attemptsToday[actionId] = (session.attemptsToday[actionId] ?? 0) + 1;
}

export function appendLine(state: GameState, session: DialogueSession, speaker: string, text: string): void {
  session.history.push({
    id: state.nextId(),
    speaker,
    text,
    day: state.day,
    minute: state.city?.minuteOfDay ?? 0,
  });
  if (session.history.length > 80) {
    session.history.splice(0, session.history.length - 80);
  }
}

export function closeDialogue(state: GameState, session: DialogueSession): void {
  session.status = 'CLOSED';
  if (state.dialogue === session) advanceDialogue(state);
}

/**
 * Fait avancer la conversation courante : une session fermée est retirée et la
 * première remise en attente de la file redevient la session courante (en pause).
 * Une seule conversation reste ACTIVE à tout moment.
 */
export function advanceDialogue(state: GameState): DialogueSession | null {
  const current = state.dialogue ?? null;
  if (current !== null && current.status === 'ACTIVE') return current;
  const queue = state.dialogueQueue ?? [];
  if (current === null || current.status === 'CLOSED') {
    const next = queue.shift() ?? null;
    // Sans file, la session fermée reste en place (comportement historique).
    if (next !== null) state.dialogue = next;
    return next;
  }
  return current;
}

/** Un combat interrompt la conversation, mais le rapport payé reste en tête. */
export function interruptForBattle(state: GameState, preserve = false): void {
  const session = state.dialogue;
  if (preserve && session) {
    session.status = 'SUSPENDED';
    state.dialogue = session;
    return;
  }
  if (session?.turnIn?.choices.length) suspendDialogue(state, session);
  else {
    state.dialogue = null;
    advanceDialogue(state);
  }
}

export function suspendDialogue(state: GameState, session: DialogueSession): void {
  session.status = 'SUSPENDED';
  const current = state.dialogue ?? null;
  if (current === session) return;
  if (current?.status === 'ACTIVE') {
    queueDialogue(state, session);
    return;
  }
  if (current?.status === 'SUSPENDED') queueDialogue(state, current);
  state.dialogue = session;
}

export function queueDialogue(state: GameState, session: DialogueSession): void {
  session.status = 'SUSPENDED';
  state.dialogueQueue ??= [];
  if (!state.dialogueQueue.some((queued) => queued.dialogueId === session.dialogueId)) {
    state.dialogueQueue.push(session);
  }
}

/** Remet une session suspendue devant les sessions déjà en attente. */
function queueDialogueFront(state: GameState, session: DialogueSession): void {
  session.status = 'SUSPENDED';
  state.dialogueQueue ??= [];
  const withoutSession = state.dialogueQueue.filter((queued) => queued.dialogueId !== session.dialogueId);
  state.dialogueQueue = [session, ...withoutSession];
}

export function activateDialogue(state: GameState, session: DialogueSession): void {
  const current = state.dialogue ?? null;
  if (current !== null && current !== session && current.status === 'SUSPENDED') {
    queueDialogue(state, current);
  }
  session.status = 'ACTIVE';
  state.dialogue = session;
}

export function contextOf(session: DialogueSession) {
  const context = SOCIAL_CONTEXTS[session.contextType];
  if (context.guardsPresent && WORLD_PLACES.some((place) => place.kind === 'village' && place.id === session.locationId)) {
    return { ...context, id: 'VILLAGE', guardsPresent: false };
  }
  return context;
}

/** Relation You→cible de la session (jamais l'inverse). */
export function sessionRelation(state: GameState, session: DialogueSession) {
  const relation = getRelation(state, session.playerCharacterId, session.targetCharacterId);
  return relation ?? ensureRelation(state, session.playerCharacterId, session.targetCharacterId);
}

/** Suspension quand le personnage devient indisponible (mort, raid, absence). */
export function ensureSessionAvailability(state: GameState, session: DialogueSession): void {
  if (state.npcs?.deadIds.includes(session.targetNpcId)) {
    suspendDialogue(state, session);
  }
  if (state.activeRaid !== null) {
    suspendDialogue(state, session);
  }
}

export function relationsSnapshotOf(state: GameState) {
  return ensureRelations(state);
}
