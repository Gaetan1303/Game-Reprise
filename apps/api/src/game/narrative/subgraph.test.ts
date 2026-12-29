import { beforeEach, describe, expect, it } from 'vitest';
import type { ScenarioDefinition } from './types.js';
import { clearRegistry, registerScenario } from './registry.js';
import { clearAdapters, choose, registerPredicate, startScenario } from './engine.js';
import { validateScenario } from './validation.js';
import { normalizeNarrativeRuntimeState } from './persistence.js';
import * as state from './state.js';

function nestedScenario(): ScenarioDefinition {
  return {
    id: 'test-subgraphs',
    version: 1,
    entry: 'root-call',
    repeat: 'once',
    variables: { value: 10, rootOnly: true },
    participants: {},
    nodes: {
      'root-call': {
        id: 'root-call',
        kind: 'subgraph',
        config: { graphId: 'outer', args: { value: 2 } },
        transitions: [{ to: 'root-after' }],
      },
      'root-after': {
        id: 'root-after',
        kind: 'narration',
        presentation: 'Retour racine.',
        transitions: [{ to: 'root-end' }],
      },
      'root-end': { id: 'root-end', kind: 'ending', transitions: [] },
    },
    graphs: {
      outer: {
        entry: 'outer-call',
        variables: { value: 99, outerOnly: true },
        nodes: {
          'outer-call': {
            id: 'outer-call',
            kind: 'subgraph',
            config: { graphId: 'inner', args: { value: 3 } },
            transitions: [{ to: 'outer-after' }],
          },
          'outer-after': {
            id: 'outer-after',
            kind: 'condition',
            transitions: [{
              to: 'outer-end',
              when: { op: 'predicate', id: 'outer-value', args: { expected: 2 } },
            }],
          },
          'outer-end': { id: 'outer-end', kind: 'ending', transitions: [] },
        },
      },
      inner: {
        entry: 'inner-check',
        variables: { value: 0 },
        nodes: {
          'inner-check': {
            id: 'inner-check',
            kind: 'condition',
            transitions: [{
              to: 'inner-end',
              when: { op: 'predicate', id: 'inner-value', args: { expected: 3 } },
            }],
          },
          'inner-end': { id: 'inner-end', kind: 'ending', transitions: [] },
        },
      },
    },
  };
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  state.clearAll();
  registerPredicate('inner-value', (context, _id, args) =>
    context.instance.graphId === 'inner' && context.instance.variables.value === args.expected);
  registerPredicate('outer-value', (context, _id, args) =>
    context.instance.graphId === 'outer' && context.instance.variables.value === args.expected);
});

describe('sous-graphes narratifs', () => {
  it('isole les variables et retourne correctement après deux appels imbriqués', () => {
    registerScenario(nestedScenario());

    const result = startScenario({ scenarioId: 'test-subgraphs', minute: 0 });

    expect(result.node.id).toBe('root-after');
    expect(result.instance.graphId).toBe('test-subgraphs');
    expect(result.instance.stack).toEqual([]);
    expect(result.instance.variables).toEqual({ value: 10, rootOnly: true });
  });

  it('permet de choisir dans un sous-graphe interactif puis de terminer le scénario racine', () => {
    const scenario = nestedScenario();
    scenario.graphs!.inner.nodes['inner-check'] = {
      id: 'inner-check',
      kind: 'choice',
      transitions: [],
      choices: [{
        id: 'continue',
        label: 'Continuer',
        visibility: 'explicit',
        transition: { to: 'inner-end' },
      }],
    };
    registerScenario(scenario);

    const started = startScenario({ scenarioId: 'test-subgraphs', minute: 0 });
    expect(started.node.id).toBe('inner-check');
    expect(started.instance.graphId).toBe('inner');

    const snapshot = normalizeNarrativeRuntimeState(state.exportNarrativeState());
    state.clearAll();
    state.restoreNarrativeState(snapshot);
    const restored = state.getInstanceOrThrow(started.instance.id);
    expect(restored.graphId).toBe('inner');
    expect(restored.stack[0]?.variables).toEqual({ value: 10, rootOnly: true });
    expect(restored.stack[1]?.variables).toEqual({ value: 2, outerOnly: true });

    const chosen = choose({
      instanceId: restored.id,
      revision: restored.revision,
      choiceId: 'continue',
      minute: 1,
    });

    expect(chosen.node.id).toBe('root-after');
    expect(chosen.instance.graphId).toBe('test-subgraphs');
    expect(chosen.instance.stack).toEqual([]);
  });

  it('refuse une récursion au-delà de la profondeur maximale', () => {
    const scenario: ScenarioDefinition = {
      id: 'test-subgraph-depth',
      version: 1,
      entry: 'call',
      repeat: 'once',
      variables: {},
      participants: {},
      nodes: {
        call: {
          id: 'call',
          kind: 'subgraph',
          config: { graphId: 'loop' },
          transitions: [{ to: 'end' }],
        },
        end: { id: 'end', kind: 'ending', transitions: [] },
      },
      graphs: {
        loop: {
          entry: 'loop',
          nodes: {
            loop: {
              id: 'loop',
              kind: 'subgraph',
              config: { graphId: 'loop' },
              transitions: [{ to: 'loop-end' }],
            },
            'loop-end': { id: 'loop-end', kind: 'ending', transitions: [] },
          },
        },
      },
    };
    registerScenario(scenario);

    expect(() => startScenario({ scenarioId: 'test-subgraph-depth', minute: 0 })).toThrowError(
      expect.objectContaining({ code: 'SUBGRAPH_DEPTH_EXCEEDED' }),
    );
  });

  it('refuse une référence de sous-graphe inconnue', () => {
    const scenario = nestedScenario();
    scenario.nodes['root-call'].config = { graphId: 'missing' };

    const result = validateScenario(scenario);

    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('config.graphId'))).toBe(true);
  });
});
