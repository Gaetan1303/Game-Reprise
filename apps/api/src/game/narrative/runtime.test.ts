import { beforeEach, describe, expect, it } from 'vitest';
import type { ScenarioDefinition } from './types.js';
import type { NarrativeInstanceDto } from '../../../../../packages/contracts/src/narrative.js';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { applyGlobalAction } from '../commands/global.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { clearRegistry, registerScenario } from './registry.js';
import { clearAdapters, registerEffect, registerNodeHandler } from './engine.js';
import * as narrativeState from './state.js';
import { clearNarrativeEventSubscribers } from './events.js';
import { advanceNarrativeTime, currentNarrativeMinute, publishNarrativeEvent } from './runtime.js';
import { narrativeDto, narrativeInstancesDto, narrativeJournalDto } from './dto.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.city.minuteOfDay = 500;
  return state;
}

function simpleScenario(id = 'runtime-simple'): ScenarioDefinition {
  return {
    id,
    version: 1,
    entry: 'intro',
    repeat: 'once',
    variables: { secret: 'hidden' },
    participants: { contact: { kind: 'person', id: 'test-person' } },
    nodes: {
      intro: {
        id: 'intro',
        kind: 'narration',
        transitions: [{ to: 'question' }],
        presentation: 'Introduction connue.',
      },
      question: {
        id: 'question',
        kind: 'choice',
        transitions: [],
        choices: [
          { id: 'ask', label: 'Demander', visibility: 'explicit', transition: { to: 'answer' } },
          { id: 'leave', label: 'Partir', visibility: 'explicit', transition: { to: 'end' } },
        ],
      },
      answer: {
        id: 'answer',
        kind: 'narration',
        transitions: [{ to: 'end' }],
        presentation: 'Réponse connue.',
      },
      end: { id: 'end', kind: 'ending', transitions: [] },
    },
  };
}

function waitingScenario(id: string, correlationId: string, offset: number, priority = 0): ScenarioDefinition {
  return {
    id,
    version: 1,
    entry: 'wait',
    repeat: 'once',
    variables: {},
    participants: {},
    nodes: {
      wait: {
        id: 'wait',
        kind: 'wait',
        transitions: [{ to: 'end' }],
        config: { correlationId, offset, priority },
      },
      end: { id: 'end', kind: 'ending', transitions: [] },
    },
  };
}

function start(state: GameState, scenarioId: string): NarrativeInstanceDto {
  const result = applyGlobalAction(state, 'narrative-start', { scenarioId }) as { narrative: NarrativeInstanceDto };
  return result.narrative;
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  clearNarrativeEventSubscribers();
  narrativeState.clearAll();
});

describe('runtime narratif intégré au GameState', () => {
  it('route start, advance et choice puis expose un DTO filtré', () => {
    const state = readyState();
    registerScenario(simpleScenario());
    const started = start(state, 'runtime-simple');
    expect(started.mode).toBe('narration');
    expect(started.canAdvance).toBe(true);
    expect(JSON.stringify(started)).not.toContain('hidden');
    expect(JSON.stringify(started)).not.toContain('test-person');

    const advanced = applyGlobalAction(state, 'narrative-advance', {
      instanceId: started.instanceId,
      revision: started.revision,
    }) as { narrative: NarrativeInstanceDto };
    expect(advanced.narrative.mode).toBe('choice');
    expect(advanced.narrative.choices.map((choice) => choice.id)).toEqual(['ask', 'leave']);

    const chosen = applyGlobalAction(state, 'narrative-choice', {
      instanceId: started.instanceId,
      revision: advanced.narrative.revision,
      choiceId: 'leave',
    }) as { narrative: NarrativeInstanceDto };
    expect(chosen.narrative.status).toBe('completed');
  });

  it('expose les instances et le journal sans variables ni références secrètes', () => {
    const state = readyState();
    registerScenario(simpleScenario());
    start(state, 'runtime-simple');
    const before = exportSave(state);
    const instances = narrativeInstancesDto(state);
    const journal = narrativeJournalDto(state);
    expect(exportSave(state)).toBe(before);
    expect(instances).toHaveLength(1);
    expect(instances[0]).toMatchObject({ scenarioId: 'runtime-simple', title: 'runtime-simple' });
    expect(journal[0]).toMatchObject({ nodeId: 'intro', lastKnownLine: 'Introduction connue.' });
    const serialized = JSON.stringify({ instances, journal });
    expect(serialized).not.toContain('hidden');
    expect(serialized).not.toContain('test-person');
  });

  it('resume uniquement sur la corrélation exacte et déduplique les événements', () => {
    const state = readyState();
    registerScenario(waitingScenario('runtime-event', 'encounter-1', 50));
    registerNodeHandler('wait', (_context, node) => ({
      type: 'wait',
      wait: {
        eventType: 'COMBAT_RESOLVED',
        correlationId: String(node.config?.correlationId),
      },
    }));
    const started = start(state, 'runtime-event');
    expect(narrativeDto(state, started.instanceId).waiting?.eventType).toBe('COMBAT_RESOLVED');

    publishNarrativeEvent(state, {
      id: 'wrong-event',
      type: 'COMBAT_RESOLVED',
      correlationId: 'another-encounter',
      payload: { outcome: 'victory' },
    });
    expect(narrativeDto(state, started.instanceId).status).toBe('active');

    const eventInput = {
      id: 'combat-1',
      type: 'COMBAT_RESOLVED',
      correlationId: 'encounter-1',
      payload: { outcome: 'victory' },
    } as const;
    publishNarrativeEvent(state, eventInput);
    const resolved = narrativeDto(state, started.instanceId);
    expect(resolved.status).toBe('completed');
    const revision = resolved.revision;
    publishNarrativeEvent(state, eventInput);
    expect(narrativeDto(state, started.instanceId).revision).toBe(revision);
  });

  it('traite les échéances franchies dans l’ordre chronologique', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    registerScenario(waitingScenario('runtime-late', 'late', 5, 1));
    registerScenario(waitingScenario('runtime-early', 'early', 3, 9));
    registerNodeHandler('wait', (_context, node) => ({
      type: 'wait',
      wait: {
        eventType: 'LOCATION_ENTERED',
        correlationId: String(node.config?.correlationId),
        deadline: minute + Number(node.config?.offset),
        priority: Number(node.config?.priority),
        onDeadline: 'fail',
      },
    }));
    const late = start(state, 'runtime-late');
    const early = start(state, 'runtime-early');

    const result = advanceNarrativeTime(state, minute + 5);
    expect(result.deadlines).toHaveLength(2);
    expect(result.deadlines[0]).toContain(early.instanceId);
    expect(result.deadlines[1]).toContain(late.instanceId);
    expect(narrativeDto(state, early.instanceId).status).toBe('failed');
    expect(narrativeDto(state, late.instanceId).status).toBe('failed');
  });

  it('reprend automatiquement une attente dont la politique d’échéance est continue', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    registerScenario(waitingScenario('runtime-continue', 'continue', 2));
    registerNodeHandler('wait', () => ({
      type: 'wait',
      wait: {
        eventType: 'LOCATION_ENTERED',
        correlationId: 'continue',
        deadline: minute + 2,
        onDeadline: 'continue',
      },
    }));
    const started = start(state, 'runtime-continue');
    advanceNarrativeTime(state, minute + 2);
    expect(narrativeDto(state, started.instanceId).status).toBe('completed');
  });

  it('rejoue une commande idempotente sans réappliquer ses effets', () => {
    const state = readyState();
    let effectCalls = 0;
    const scenario = simpleScenario('runtime-receipt');
    scenario.nodes.question.choices = [{
      id: 'reward',
      label: 'Récompenser',
      visibility: 'explicit',
      transition: {
        to: 'end',
        effects: [{ id: 'reward', key: 'reward-1', args: {} }],
      },
    }];
    registerScenario(scenario);
    registerEffect('reward', () => {
      effectCalls += 1;
      return true;
    });
    const started = start(state, 'runtime-receipt');
    const advanced = applyGlobalAction(state, 'narrative-advance', {
      instanceId: started.instanceId,
      revision: started.revision,
    }) as { narrative: NarrativeInstanceDto };
    const payload = {
      instanceId: started.instanceId,
      revision: advanced.narrative.revision,
      choiceId: 'reward',
      requestId: 'request-1',
    };
    applyGlobalAction(state, 'narrative-choice', payload);
    expect(effectCalls).toBe(1);
    applyGlobalAction(state, 'narrative-choice', payload);
    expect(effectCalls).toBe(1);
  });

  it('restaure le GameState et le runtime après un effet en échec', () => {
    const state = readyState();
    const scenario = simpleScenario('runtime-rollback');
    scenario.nodes.question.choices = [{
      id: 'fail',
      label: 'Échouer',
      visibility: 'explicit',
      transition: {
        to: 'end',
        effects: [{ id: 'failing', key: 'failing-1', args: {} }],
      },
    }];
    registerScenario(scenario);
    registerEffect('failing', () => {
      state.player.experience += 10;
      return false;
    });
    const started = start(state, 'runtime-rollback');
    const advanced = applyGlobalAction(state, 'narrative-advance', {
      instanceId: started.instanceId,
      revision: started.revision,
    }) as { narrative: NarrativeInstanceDto };
    const before = exportSave(state);
    const experience = state.player.experience;

    expect(() => applyGlobalAction(state, 'narrative-choice', {
      instanceId: started.instanceId,
      revision: advanced.narrative.revision,
      choiceId: 'fail',
    })).toThrow();
    expect(state.player.experience).toBe(experience);
    expect(exportSave(state)).toBe(before);
  });

  it('round-trip le bloc narratif et refuse une version future', () => {
    const state = readyState();
    registerScenario(simpleScenario('runtime-save'));
    const started = start(state, 'runtime-save');
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.narrative?.instances).toHaveLength(1);
    expect(narrativeDto(restored, started.instanceId).instanceId).toBe(started.instanceId);

    const raw = JSON.parse(exportSave(state)) as { narrative: { version: number } };
    raw.narrative.version = 2;
    expect(() => restoreSave(createGameState(), JSON.stringify(raw))).toThrow(/narrative/i);
  });
});
