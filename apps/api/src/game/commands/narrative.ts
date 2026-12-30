import type { GameState } from '../state/types.js';
import type { Ref, Scalar } from '../narrative/types.js';
import { runInTransaction } from '../state/rollback.js';
import * as engine from '../narrative/engine.js';
import * as narrativeState from '../narrative/state.js';
import { processDeadlines } from '../narrative/scheduler.js';
import { advanceNarrativeTime, currentNarrativeMinute, withNarrativeRuntime } from '../narrative/runtime.js';
import { getScenario } from '../narrative/registry.js';
import { consumeDayMinutes } from '../city/state.js';
import { narrativeDto } from '../narrative/dto.js';
import { TSUNADE_NARRATIVE_SCENARIO_ID } from '../quests/tsunadeNarrativeState.js';
import { TAVERNIERE_NARRATIVE_SCENARIO_ID } from '../quests/taverniereNarrativeState.js';
import { registerWorldNarrativeAdapters } from '../narrative/worldAdapters.js';
import { PROLOGUE_NARRATIVE_SCENARIO_ID } from '../quests/prologueNarrativeState.js';
import {
  OWNERLESS_BLADE_SCENARIO_ID,
  OWNERLESS_STARTED_FLAG,
  OWNERLESS_ABANDONED_FLAG,
  ownerlessBladeStartBlockReason,
} from '../quests/ownerlessBladeAccess.js';
import { registerOwnerlessBladeNarrative } from '../quests/ownerlessBladeNarrative.js';
import { setStoryFlag } from '../systems/narrative.js';

const LEGACY_BUSINESS_TIME_AUTHORITY_SCENARIOS = new Set([
  TSUNADE_NARRATIVE_SCENARIO_ID,
  TAVERNIERE_NARRATIVE_SCENARIO_ID,
  PROLOGUE_NARRATIVE_SCENARIO_ID,
]);

function requiredString(payload: Readonly<Record<string, unknown>>, key: string): string {
  const value = payload[key];
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${key} est requis.`);
  return value;
}

function requiredRevision(payload: Readonly<Record<string, unknown>>): number {
  const value = payload.revision;
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new TypeError('revision est requise.');
  return value as number;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(',')}}`;
}

function scalarRecord(value: unknown, key: string): Record<string, Scalar> | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${key} doit être un objet.`);
  }
  const result: Record<string, Scalar> = {};
  for (const [name, entry] of Object.entries(value)) {
    if (entry !== null && !['string', 'number', 'boolean'].includes(typeof entry)) {
      throw new TypeError(`${key}.${name} doit être scalaire.`);
    }
    result[name] = entry as Scalar;
  }
  return result;
}

function refRecord(value: unknown): Record<string, Ref> | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('bindings doit être un objet.');
  }
  const result: Record<string, Ref> = {};
  for (const [name, entry] of Object.entries(value)) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new TypeError(`bindings.${name} est invalide.`);
    }
    const ref = entry as Record<string, unknown>;
    if (!['person', 'location', 'faction', 'item'].includes(String(ref.kind)) ||
      typeof ref.id !== 'string' || ref.id.length === 0) {
      throw new TypeError(`bindings.${name} est invalide.`);
    }
    result[name] = { kind: ref.kind as Ref['kind'], id: ref.id };
  }
  return result;
}

function assertCursor(payload: Readonly<Record<string, unknown>>, instanceId: string): void {
  const instance = narrativeState.getInstanceOrThrow(instanceId);
  if (payload.nodeId !== undefined && payload.nodeId !== instance.nodeId) {
    throw new engine.NarrativeEngineError('Curseur de nœud obsolète.', 'STALE_NODE', instanceId);
  }
  if (payload.visit !== undefined && payload.visit !== instance.visit) {
    throw new engine.NarrativeEngineError('Curseur de visite obsolète.', 'STALE_VISIT', instanceId);
  }
}

function execute(
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
  operation: (minute: number) => string,
) {
  registerWorldNarrativeAdapters();
  registerOwnerlessBladeNarrative();
  return runInTransaction(state, () => withNarrativeRuntime(state, () => {
    if (typeof payload.instanceId === 'string' &&
      narrativeState.getInstance(payload.instanceId)?.scenarioId === PROLOGUE_NARRATIVE_SCENARIO_ID) {
      throw new Error('La projection du prologue est en lecture seule.');
    }
    const requestId = payload.requestId === undefined
      ? typeof payload.commandId === 'string' ? payload.commandId : undefined
      : requiredString(payload, 'requestId');
    const fingerprint = stableStringify(Object.fromEntries(
      Object.entries(payload).filter(([key]) => key !== 'requestId' && key !== 'commandId'),
    ));
    if (requestId !== undefined) {
      const previous = narrativeState.findCommandReceipt(requestId);
      if (previous !== undefined) {
        if (previous.fingerprint !== fingerprint) {
          throw new Error('requestId déjà utilisé avec une charge différente.');
        }
        return { narrative: narrativeDto(state, previous.instanceId) };
      }
    }

    const minute = currentNarrativeMinute(state);
    const instanceId = operation(minute);
    const minuteAfterOperation = currentNarrativeMinute(state);
    if (minuteAfterOperation > minute) advanceNarrativeTime(state, minuteAfterOperation);
    processDeadlines(currentNarrativeMinute(state));
    const dto = narrativeDto(state, instanceId);
    if (requestId !== undefined) {
      narrativeState.recordCommandReceipt({ requestId, fingerprint, instanceId });
    }
    state.dungeon.version += 1;
    return { narrative: dto };
  }));
}

export function narrativeStartCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const scenarioId = requiredString(payload, 'scenarioId');
  if (scenarioId === TSUNADE_NARRATIVE_SCENARIO_ID) {
    throw new Error('La dette de Tsunade doit être ouverte via tsunade-quest-start.');
  }
  if (scenarioId === TAVERNIERE_NARRATIVE_SCENARIO_ID) {
    throw new Error('La quête de la Tavernière doit être ouverte via taverniere-quest-start.');
  }
  if (scenarioId === PROLOGUE_NARRATIVE_SCENARIO_ID) {
    throw new Error('La projection du prologue reste pilotée par les commandes legacy.');
  }
  if (scenarioId === OWNERLESS_BLADE_SCENARIO_ID) {
    throw new Error('La lame sans propriétaire doit être ouverte via ownerless-blade-start.');
  }
  const variables = scalarRecord(payload.variables, 'variables');
  const bindings = refRecord(payload.bindings);
  return execute(state, payload, (minute) =>
    engine.startScenario({ scenarioId, minute, variables, bindings }).instance.id);
}

export function ownerlessBladeStartCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return execute(state, payload, (minute) => {
    const reason = ownerlessBladeStartBlockReason(state);
    if (reason) throw new Error(reason);
    setStoryFlag(state, OWNERLESS_STARTED_FLAG);
    return engine.startScenario({ scenarioId: OWNERLESS_BLADE_SCENARIO_ID, minute }).instance.id;
  });
}

export function narrativeAdvanceCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  return execute(state, payload, (minute) => {
    assertCursor(payload, instanceId);
    return engine.advance({ instanceId, revision, minute }).instance.id;
  });
}

export function narrativeChoiceCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  const choiceId = requiredString(payload, 'choiceId');
  return execute(state, payload, (minute) => {
    assertCursor(payload, instanceId);
    const instance = narrativeState.getInstanceOrThrow(instanceId);
    if (instance.scenarioId === TAVERNIERE_NARRATIVE_SCENARIO_ID &&
      typeof payload.slaveId === 'string') {
      narrativeState.setVariable(instanceId, 'requestedSlaveId', payload.slaveId);
    }
    const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
    const currentNode = definition ? engine.getCurrentGraph(definition, instance).nodes[instance.nodeId] : undefined;
    const minutes = currentNode?.choices?.find(candidate => candidate.id === choiceId)?.minutes ?? 0;
    const result = engine.choose({ instanceId, revision, choiceId, minute });
    if (minutes > 0 && !LEGACY_BUSINESS_TIME_AUTHORITY_SCENARIOS.has(instance.scenarioId)) {
      consumeDayMinutes(state, minutes);
    }
    return result.instance.id;
  });
}

export function narrativeInterruptCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  return execute(state, payload, () => {
    assertCursor(payload, instanceId);
    return engine.interrupt({ instanceId, revision }).id;
  });
}

export function narrativeResumeCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  return execute(state, payload, () => {
    assertCursor(payload, instanceId);
    if (narrativeState.getInstanceOrThrow(instanceId).wait !== null) {
      throw new Error('L’instance attend encore un événement métier.');
    }
    return engine.resume({ instanceId, revision }).id;
  });
}

export function narrativeCheckpointCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  return execute(state, payload, (minute) => {
    assertCursor(payload, instanceId);
    return engine.createCheckpoint({ instanceId, revision, minute, manual: true }).instance.id;
  });
}

export function narrativeAbandonCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const instanceId = requiredString(payload, 'instanceId');
  const revision = requiredRevision(payload);
  return execute(state, payload, () => {
    assertCursor(payload, instanceId);
    const instance = narrativeState.getInstanceOrThrow(instanceId);
    const result = engine.abandon({ instanceId, revision });
    if (instance.scenarioId === OWNERLESS_BLADE_SCENARIO_ID) {
      setStoryFlag(state, OWNERLESS_ABANDONED_FLAG);
    }
    return result.id;
  });
}
