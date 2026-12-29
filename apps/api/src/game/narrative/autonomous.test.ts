import { beforeEach, describe, expect, it } from 'vitest';
import type { AutonomousEventTemplate } from './types.js';
import { clearAutonomousTemplates, registerAutonomousTemplate } from './autonomousRegistry.js';
import { clearNarrativeEventSubscribers } from './events.js';
import { rememberNarrative } from './memory.js';
import { advanceNarrativeTime, currentNarrativeMinute, withNarrativeRuntime } from './runtime.js';
import * as narrativeState from './state.js';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { exportSave, restoreSave } from '../persistence/save.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.city.minuteOfDay = 500;
  return state;
}

function template(id: string, overrides: Partial<AutonomousEventTemplate> = {}): AutonomousEventTemplate {
  return {
    id,
    version: 1,
    eventType: 'AUTONOMOUS_TEST',
    correlationId: `test:${id}`,
    ...overrides,
  };
}

beforeEach(() => {
  clearAutonomousTemplates();
  clearNarrativeEventSubscribers();
  narrativeState.clearAll();
});

describe('templates d’événements autonomes', () => {
  it('émet dans un ordre déterministe avec conditions et bindings', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    withNarrativeRuntime(state, () => {
      rememberNarrative({
        type: 'rumor',
        subject: 'tsunade',
        participants: ['hero'],
        source: {},
        importance: 1,
        visibility: 'player',
        facts: [{ key: 'location', value: 'casino', confirmed: true }],
      });
    });
    registerAutonomousTemplate(template('b-rumor', {
      priority: 1,
      eventType: 'RUMOR_READY',
      correlationId: 'rumor:{{location}}',
      when: {
        op: 'all',
        args: [
          { op: 'event', types: ['TIME_ADVANCED'] },
          { op: 'memory', type: 'rumor', subject: 'tsunade', confirmed: true },
          { op: 'minute', gte: minute },
        ],
      },
      bindings: {
        location: { op: 'memory', type: 'rumor', subject: 'tsunade', fact: 'location', confirmed: true },
        to: { op: 'event', path: 'payload.to' },
      },
    }));
    registerAutonomousTemplate(template('a-first', {
      priority: 2,
      bindings: { minute: { op: 'minute' }, label: { op: 'literal', value: 'départ' } },
    }));

    advanceNarrativeTime(state, minute);

    const autonomous = state.narrative!.events.filter((event) => event.type !== 'TIME_ADVANCED');
    expect(autonomous.map((event) => event.id)).toEqual([
      'autonomous:a-first:1',
      'autonomous:b-rumor:1',
    ]);
    expect(autonomous[0].payload).toEqual({
      minute,
      label: 'départ',
      templateId: 'a-first',
      templateVersion: 1,
    });
    expect(autonomous[1].correlationId).toBe('rumor:casino');
    expect(autonomous[1].payload).toMatchObject({ location: 'casino', to: minute });
    expect(autonomous[1].causationId).toBe(state.narrative!.events[0].id);
  });

  it('est idempotent à la même minute et respecte cooldown et maxRepeats après save', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    registerAutonomousTemplate(template('rumor', { cooldownMinutes: 10, maxRepeats: 2 }));

    advanceNarrativeTime(state, minute);
    advanceNarrativeTime(state, minute);
    expect(state.narrative!.events.filter((event) => event.type === 'AUTONOMOUS_TEST')).toHaveLength(1);

    const restored = restoreSave(createGameState(), exportSave(state));
    advanceNarrativeTime(restored, minute + 5);
    expect(restored.narrative!.events.filter((event) => event.type === 'AUTONOMOUS_TEST')).toHaveLength(1);
    advanceNarrativeTime(restored, minute + 10);
    advanceNarrativeTime(restored, minute + 20);
    expect(restored.narrative!.events.filter((event) => event.type === 'AUTONOMOUS_TEST')).toHaveLength(2);
    expect(narrativeState.getAutonomousReceipt('rumor')).toMatchObject({ count: 2, lastMinute: minute + 10 });
    expect(restored.narrative!.autonomousReceipts).toEqual([
      expect.objectContaining({ templateId: 'rumor', count: 2, lastMinute: minute + 10 }),
    ]);
  });

  it('rejoue exactement les mêmes émissions depuis une sauvegarde', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    registerAutonomousTemplate(template('rumor', {
      bindings: { minute: { op: 'minute' } },
    }));
    advanceNarrativeTime(state, minute);
    const serialized = exportSave(state);
    const left = restoreSave(createGameState(), serialized);
    const right = restoreSave(createGameState(), serialized);

    advanceNarrativeTime(left, minute + 10);
    advanceNarrativeTime(right, minute + 10);

    expect(left.narrative).toEqual(right.narrative);
    expect(left.narrative!.events.filter((event) => event.type === 'AUTONOMOUS_TEST').map((event) => event.id))
      .toEqual(['autonomous:rumor:1', 'autonomous:rumor:2']);
  });

  it('n’émet pas si un binding requis est absent', () => {
    const state = readyState();
    const minute = currentNarrativeMinute(state);
    registerAutonomousTemplate(template('missing', {
      bindings: { location: { op: 'memory', type: 'rumor', subject: 'tsunade', fact: 'location' } },
    }));

    advanceNarrativeTime(state, minute);

    expect(state.narrative!.events.filter((event) => event.type === 'AUTONOMOUS_TEST')).toEqual([]);
    expect(state.narrative!.autonomousReceipts).toEqual([]);
  });
});
