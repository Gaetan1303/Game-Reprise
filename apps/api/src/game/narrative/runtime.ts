import type { GameState } from '../state/types.js';
import type { DomainEvent, NarrativeRuntimeState } from './types.js';
import * as narrativeState from './state.js';
import { publishEvent, type NarrativeEventInput } from './events.js';
import { processDeadlines } from './scheduler.js';
import { emitAutonomousEvents } from './autonomous.js';

let runtimeDepth = 0;
let activeGameState: GameState | undefined;

/** Partie courante pendant un adaptateur métier synchrone. */
export function currentGameState(): GameState | undefined {
  return activeGameState;
}

/** Horloge métier absolute : jamais Date.now pour une échéance narrative. */
export function currentNarrativeMinute(state: GameState): number {
  return state.day * 1_440 + (state.city?.minuteOfDay ?? 0);
}

export function ensureNarrativeRuntime(state: GameState): NarrativeRuntimeState {
  if (state.narrative === undefined) {
    state.narrative = narrativeState.createEmptyNarrativeRuntimeState();
  }
  return state.narrative;
}

/**
 * Charge le bloc narratif de la partie dans le store du moteur, exécute
 * l’opération puis répercute le résultat dans le GameState. En cas d’erreur, le store redevient
 * immédiatement celui de la sauvegarde courante ; `runInTransaction` restaure
 * ensuite le GameState complet.
 */
export interface NarrativeRuntimeOptions {
  /** false pour les projections DTO purement lecture. */
  persist?: boolean;
}

export function withNarrativeRuntime<T>(
  state: GameState,
  operation: () => T,
  options: NarrativeRuntimeOptions = {},
): T {
  if (runtimeDepth > 0) return operation();
  const persist = options.persist ?? true;
  if (persist) ensureNarrativeRuntime(state);
  const snapshot = state.narrative ?? narrativeState.createEmptyNarrativeRuntimeState();

  narrativeState.restoreNarrativeState(snapshot);
  const currentMinute = currentNarrativeMinute(state);
  narrativeState.setNarrativeMinute(currentMinute);
  if (narrativeState.getLastMinute() < currentMinute) {
    narrativeState.setLastMinute(currentMinute);
  }
  const previousGameState = activeGameState;
  activeGameState = state;
  runtimeDepth += 1;
  try {
    const result = operation();
    if (persist) {
      const currentMinuteAfterOperation = currentNarrativeMinute(state);
      if (narrativeState.getLastMinute() < currentMinuteAfterOperation) {
        narrativeState.setLastMinute(currentMinuteAfterOperation);
      }
      state.narrative = narrativeState.exportNarrativeState();
    }
    return result;
  } catch (error) {
    narrativeState.restoreNarrativeState(snapshot);
    throw error;
  } finally {
    activeGameState = previousGameState;
    runtimeDepth -= 1;
  }
}

export function publishNarrativeEvent(
  state: GameState,
  input: Omit<NarrativeEventInput, 'minute'> & { minute?: number },
): DomainEvent {
  return withNarrativeRuntime(state, () => {
    const minute = input.minute ?? currentNarrativeMinute(state);
    const event = publishEvent({ ...input, minute });
    processDeadlines(minute);
    return event;
  });
}

export interface TimeAdvanceResult {
  event: DomainEvent;
  deadlines: string[];
}

/** Fait avancer l’horloge narrative en traitant toutes les échéances franchies. */
export function advanceNarrativeTime(state: GameState, targetMinute: number): TimeAdvanceResult {
  if (!Number.isSafeInteger(targetMinute) || targetMinute < 0) {
    throw new TypeError('La minute cible est invalide.');
  }
  return withNarrativeRuntime(state, () => {
    const previousMinute = narrativeState.getLastMinute();
    if (targetMinute < previousMinute || targetMinute < currentNarrativeMinute(state)) {
      throw new Error('La minute narrative ne peut pas reculer.');
    }
    const deadlines = processDeadlines(targetMinute);
    narrativeState.setLastMinute(targetMinute);
    const event = publishEvent({
      type: 'TIME_ADVANCED',
      correlationId: `time:${targetMinute}`,
      minute: targetMinute,
      payload: { from: previousMinute, to: targetMinute },
    });
    deadlines.push(...processDeadlines(targetMinute));
    narrativeState.setLastMinute(targetMinute);
    emitAutonomousEvents({ minute: targetMinute, trigger: event });
    return { event, deadlines };
  });
}
