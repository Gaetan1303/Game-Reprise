import { beforeEach, describe, expect, it } from 'vitest';
import type { Condition, ScenarioDefinition } from './types.js';
import { clearRegistry, registerScenario } from './registry.js';
import { choose, clearAdapters, evaluateCondition, startScenario } from './engine.js';
import { registerWorldNarrativeAdapters } from './worldAdapters.js';
import { currentGameState, withNarrativeRuntime } from './runtime.js';
import * as narrativeState from './state.js';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { defaultSinState } from '../../../../../packages/content/src/index.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.player.sin = defaultSinState();
  return state;
}

function evaluate(state: GameState, condition: Condition): boolean {
  return withNarrativeRuntime(state, () => {
    registerWorldNarrativeAdapters();
    const definition: ScenarioDefinition = {
      id: 'world-predicate-test', version: 1, entry: 'end', repeat: 'once', variables: {}, participants: {},
      nodes: { end: { id: 'end', kind: 'ending', transitions: [] } },
    };
    const instance = narrativeState.createInstance({
      id: 'world-predicate-instance', scenarioId: definition.id, scenarioVersion: 1,
      nodeId: 'end', variables: {}, bindings: {}, createdAt: 0,
    });
    return evaluateCondition(condition, { instance, definition, minute: 0 });
  });
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  narrativeState.clearAll();
});

describe('adaptateurs narratifs monde', () => {
  it('lit les flags, factions et Péchés sans modifier l’état', () => {
    const state = readyState();
    state.storyFlags.TEST_WORLD_FLAG = true;
    state.player.soul.factionStanding.Voss = 3;
    state.player.sin.taint.greed = 20;
    state.player.sin.learned['greed.trunk.price'] = 2;
    const before = structuredClone({
      flags: state.storyFlags,
      standing: state.player.soul.factionStanding,
      sin: state.player.sin,
    });

    expect(evaluate(state, { op: 'predicate', id: 'story-flag', args: { flag: 'TEST_WORLD_FLAG' } })).toBe(true);
    expect(evaluate(state, { op: 'predicate', id: 'faction-standing', args: { faction: 'Voss', min: 3 } })).toBe(true);
    expect(evaluate(state, { op: 'predicate', id: 'sin-taint', args: { sin: 'greed', min: 20 } })).toBe(true);
    expect(evaluate(state, { op: 'predicate', id: 'sin-talent-rank', args: { talent: 'greed.trunk.price', rank: 2 } })).toBe(true);
    expect({
      flags: state.storyFlags,
      standing: state.player.soul.factionStanding,
      sin: state.player.sin,
    }).toEqual(before);
    expect(currentGameState()).toBeUndefined();
  });

  it('applique un effet de Souillure via le service existant', () => {
    const state = readyState();
    const definition: ScenarioDefinition = {
      id: 'world-sin-effect', version: 1, entry: 'choice', repeat: 'once', variables: {}, participants: {},
      nodes: {
        choice: {
          id: 'choice', kind: 'choice', transitions: [],
          choices: [{
            id: 'taint', label: 'Acte', visibility: 'explicit',
            transition: {
              to: 'end',
              effects: [{
                id: 'sin-taint', key: 'unique:world-sin-test',
                args: { sin: 'greed', amount: 5, actKey: 'world-test:greed' },
              }],
            },
          }],
        },
        end: { id: 'end', kind: 'ending', transitions: [] },
      },
    };
    registerScenario(definition);

    withNarrativeRuntime(state, () => {
      registerWorldNarrativeAdapters();
      const started = startScenario({ scenarioId: definition.id, minute: 0 });
      choose({ instanceId: started.instance.id, revision: started.instance.revision, choiceId: 'taint', minute: 1 });
    });

    expect(state.player.sin.taint.greed).toBe(5);
    expect(state.player.sin.grantedActs).toContain('world-test:greed');
  });
});
