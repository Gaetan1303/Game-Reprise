import { beforeEach, describe, expect, it } from 'vitest';
import type { NarrativeInstanceDto } from '../../../../../packages/contracts/src/narrative.js';
import type { ScenarioDefinition } from './types.js';
import { clearRegistry, registerScenario } from './registry.js';
import { clearAdapters, registerEffect } from './engine.js';
import { clearAutonomousTemplates } from './autonomousRegistry.js';
import { clearNarrativeEventSubscribers, publishEvent } from './events.js';
import { rememberNarrative } from './memory.js';
import { normalizeNarrativeRuntimeState, createEmptyState } from './persistence.js';
import * as narrativeState from './state.js';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { applyGlobalAction } from '../commands/global.js';
import { NARRATIVE_LIMITS } from './types.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.city.minuteOfDay = 500;
  return state;
}

function replayScenario(): ScenarioDefinition {
  return {
    id: 'replay-scenario', version: 1, entry: 'intro', repeat: 'once', variables: { count: 0 }, participants: {},
    nodes: {
      intro: { id: 'intro', kind: 'narration', presentation: 'Début.', transitions: [{ to: 'question' }] },
      question: {
        id: 'question', kind: 'choice', transitions: [],
        choices: [{
          id: 'go', label: 'Continuer', visibility: 'explicit',
          transition: {
            to: 'answer',
            effects: [{ id: 'replay-effect', key: 'unique:replay-effect', args: {} }],
          },
        }],
      },
      answer: { id: 'answer', kind: 'narration', presentation: 'Suite.', transitions: [{ to: 'end' }] },
      end: { id: 'end', kind: 'ending', transitions: [] },
    },
  };
}

function runCommands(state: GameState): {
  dto: NarrativeInstanceDto;
  finishPayload: { instanceId: string; revision: number; requestId: string };
} {
  let current = (applyGlobalAction(state, 'narrative-start', {
    scenarioId: 'replay-scenario', requestId: 'start',
  }) as { narrative: NarrativeInstanceDto }).narrative;
  current = (applyGlobalAction(state, 'narrative-advance', {
    instanceId: current.instanceId, revision: current.revision, requestId: 'advance',
  }) as { narrative: NarrativeInstanceDto }).narrative;
  current = (applyGlobalAction(state, 'narrative-choice', {
    instanceId: current.instanceId, revision: current.revision, choiceId: 'go', requestId: 'choice',
  }) as { narrative: NarrativeInstanceDto }).narrative;
  const finishPayload = { instanceId: current.instanceId, revision: current.revision, requestId: 'finish' };
  const dto = (applyGlobalAction(state, 'narrative-advance', finishPayload) as { narrative: NarrativeInstanceDto }).narrative;
  return { dto, finishPayload };
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  clearAutonomousTemplates();
  clearNarrativeEventSubscribers();
  narrativeState.clearAll();
});

describe('rejeu et durcissement du runtime narratif', () => {
  it('répare les compteurs et le graphe des saves anciennes', () => {
    const legacy = {
      ...createEmptyState(),
      instances: [{
        id: 'legacy:instance:4', scenarioId: 'legacy', scenarioVersion: 1, revision: 0,
        status: 'active', nodeId: 'end', visit: 0, variables: {}, bindings: {}, stack: [], wait: null,
        checkpointId: null, createdAt: 0, updatedAt: 0,
      }],
      checkpoints: [{
        id: 'legacy:instance:4:checkpoint:7', instanceId: 'legacy:instance:4', nodeId: 'end',
        visit: 0, revision: 0, stack: [], wait: null, presentationCursor: 0, createdAt: 0, manual: false,
      }],
      events: [{
        id: 'narrative-event-7', type: 'TIME_ADVANCED', schemaVersion: 1, minute: 7, sequence: 7,
        correlationId: 'time:7', payload: {},
      }],
      memory: [{
        id: 'memory:9', type: 'fact', subject: 'hero', participants: [], source: {}, minute: 0,
        importance: 1, visibility: 'private', facts: [],
      }],
    };

    const normalized = normalizeNarrativeRuntimeState(legacy);

    expect(normalized.instances[0]?.graphId).toBe('legacy');
    expect(normalized.checkpoints[0]?.graphId).toBe('legacy');
    expect(normalized.eventSequence).toBe(7);
    expect(normalized.memorySequence).toBe(9);
    expect(normalized.instanceCounter).toBe(4);
    expect(normalized.checkpointCounter).toBe(7);
  });

  it('borne les checkpoints, la mémoire, les événements et les reçus', () => {
    const instance = narrativeState.createInstance({
      id: 'bounds:instance:1', scenarioId: 'bounds', scenarioVersion: 1, nodeId: 'end',
      variables: {}, bindings: {}, createdAt: 0,
    });
    for (let index = 0; index < 300; index += 1) {
      narrativeState.saveCheckpoint({
        id: `bounds:instance:1:checkpoint:${index}`, instanceId: instance.id, nodeId: 'end',
        visit: index, revision: index, stack: [], wait: null, presentationCursor: 0,
        createdAt: index, manual: false,
      });
      rememberNarrative({
        type: 'fact', subject: 'hero', participants: [], source: {}, minute: index,
        importance: 1, visibility: 'private', facts: [],
      });
      publishEvent({ type: 'TIME_ADVANCED', correlationId: `time:${index}`, minute: index, payload: {} });
      narrativeState.recordCommandReceipt({ requestId: `request:${index}`, fingerprint: 'x', instanceId: instance.id });
    }

    const snapshot = narrativeState.exportNarrativeState();
    expect(snapshot.checkpoints.length).toBeLessThanOrEqual(NARRATIVE_LIMITS.maxCheckpoints);
    expect(snapshot.memory.length).toBeLessThanOrEqual(NARRATIVE_LIMITS.maxMemoryEntries);
    expect(snapshot.events.length).toBeLessThanOrEqual(NARRATIVE_LIMITS.maxEventHistory);
    expect(snapshot.commandReceipts.length).toBeLessThanOrEqual(NARRATIVE_LIMITS.maxCommandReceipts);
    expect(snapshot.checkpoints.some((checkpoint) => checkpoint.id === instance.checkpointId)).toBe(true);
  });

  it('rejoue les mêmes commandes depuis la même origine sans double effet', () => {
    registerScenario(replayScenario());
    registerEffect('replay-effect', (context) => {
      context.instance.variables.count = Number(context.instance.variables.count ?? 0) + 1;
      return true;
    });
    const origin = readyState();
    const serialized = exportSave(origin);
    const expected = restoreSave(createGameState(), serialized);
    const left = restoreSave(createGameState(), serialized);
    const right = restoreSave(createGameState(), serialized);

    const expectedRun = runCommands(expected);
    const leftRun = runCommands(left);
    runCommands(right);

    expect(leftRun.dto).toEqual(expectedRun.dto);
    expect(exportSave(left)).toBe(exportSave(right));
    expect(exportSave(left)).toBe(exportSave(expected));
    expect(left.narrative?.instances[0]?.variables.count).toBe(1);

    const beforeReplay = exportSave(left);
    applyGlobalAction(left, 'narrative-advance', leftRun.finishPayload);
    expect(exportSave(left)).toBe(beforeReplay);
  });
});
