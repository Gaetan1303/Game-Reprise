import { describe, it, expect, beforeEach } from 'vitest';
import type { ScenarioDefinition, NarrativeInstance, ScenarioDefinition as ScenarioDef } from './types.js';
import type { EvaluationContext } from './engine.js';
import { registerScenario, getScenario, clearRegistry, scenarioExists } from './registry.js';
import { validateScenario } from './validation.js';
import * as state from './state.js';
import {
  startScenario,
  advance,
  choose,
  interrupt,
  resume,
  abandon,
  createCheckpoint,
  registerPredicate,
  clearAdapters,
  evaluateCondition,
  visibleChoices,
  isChoiceEnabled,
  NarrativeEngineError,
} from './engine.js';

/**
 * Tests du moteur narratif générique (lot 1).
 * Référence : NARRATIVE.md section 18 (matrice de tests).
 */

function makeSimpleScenario(): ScenarioDefinition {
  return {
    id: 'test-simple',
    version: 1,
    entry: 'intro',
    repeat: 'once',
    variables: { clues: 0 },
    participants: { contact: { kind: 'person', id: 'test-person' } },
    nodes: {
      intro: {
        id: 'intro',
        kind: 'narration',
        transitions: [{ to: 'question' }],
        presentation: 'Bonjour, voilà une introduction.',
      },
      question: {
        id: 'question',
        kind: 'choice',
        transitions: [],
        choices: [
          {
            id: 'ask',
            label: 'Demander des précisions',
            visibility: 'explicit',
            transition: { to: 'answer' },
          },
          {
            id: 'leave',
            label: 'Partir',
            visibility: 'explicit',
            transition: { to: 'end' },
          },
        ],
      },
      answer: {
        id: 'answer',
        kind: 'narration',
        transitions: [{ to: 'end' }],
        presentation: 'Voici la réponse.',
      },
      end: {
        id: 'end',
        kind: 'ending',
        transitions: [],
        config: { status: 'completed' },
      },
    },
  };
}

function makeContext(instance?: Partial<NarrativeInstance>, definition?: ScenarioDef, minute = 0): EvaluationContext {
  return {
    instance: instance as NarrativeInstance,
    definition: definition as ScenarioDefinition,
    minute,
  };
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  state.clearAll();
});

describe('registre', () => {
  it('enregistre et récupère un scénario', () => {
    const scenario = makeSimpleScenario();
    registerScenario(scenario);
    expect(scenarioExists('test-simple')).toBe(true);
    expect(getScenario('test-simple')).toEqual(scenario);
  });

  it('refuse le doublon de version', () => {
    registerScenario(makeSimpleScenario());
    expect(() => registerScenario(makeSimpleScenario())).toThrow();
  });

  it('permet d\'enregistrer une version supérieure', () => {
    registerScenario(makeSimpleScenario());
    const v2 = { ...makeSimpleScenario(), version: 2 };
    expect(() => registerScenario(v2)).not.toThrow();
    expect(getScenario('test-simple')?.version).toBe(2);
  });
});

describe('validateur', () => {
  it('valide un scénario correct', () => {
    const result = validateScenario(makeSimpleScenario());
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('refuse une cible de transition inexistante (N02)', () => {
    const scenario = makeSimpleScenario();
    scenario.nodes.intro.transitions = [{ to: 'nœud-inexistant' }];
    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.message.includes('inconnue'))).toBe(true);
  });

  it('refuse un nœud choice sans choix', () => {
    const scenario = makeSimpleScenario();
    scenario.nodes.question.choices = [];
    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
  });

  it('refuse un type de nœud inconnu', () => {
    const scenario = makeSimpleScenario();
    // Simule un JSON externe avec un kind invalide
    const raw = JSON.parse(JSON.stringify(scenario)) as { nodes: Record<string, { kind: string }> };
    raw.nodes.intro.kind = 'nœud-bidon';
    const result = validateScenario(raw as unknown as ScenarioDefinition);
    expect(result.valid).toBe(false);
  });

  it('refuse un ID de choix dupliqué', () => {
    const scenario = makeSimpleScenario();
    scenario.nodes.question.choices!.push({
      id: 'ask',
      label: 'Doublon',
      visibility: 'explicit',
      transition: { to: 'end' },
    });
    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.message.includes('dupliqué'))).toBe(true);
  });

  it('refuse un cycle automatique (N02)', () => {
    const scenario: ScenarioDefinition = {
      id: 'test-cycle',
      version: 1,
      entry: 'a',
      repeat: 'once',
      variables: {},
      participants: {},
      nodes: {
        a: { id: 'a', kind: 'condition', transitions: [{ to: 'b' }] },
        b: { id: 'b', kind: 'condition', transitions: [{ to: 'a' }] },
      },
    };
    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.message.includes('Cycle'))).toBe(true);
  });

  it('refuse une condition invalide', () => {
    const scenario = makeSimpleScenario();
    // Simule un JSON avec un op invalide
    const raw = JSON.parse(JSON.stringify(scenario)) as {
      nodes: Record<string, { transitions: Array<{ to: string; when?: { op: string; id: string; args: Record<string, never> } }> }>;
    };
    raw.nodes.intro.transitions = [
      { to: 'question', when: { op: 'predicate-invalide', id: '', args: {} } },
    ];
    const result = validateScenario(raw as unknown as ScenarioDefinition);
    expect(result.valid).toBe(false);
  });
});

describe('moteur : démarrage', () => {
  it('démarre une instance et draine les nœuds automatiques', () => {
    registerScenario(makeSimpleScenario());
    const result = startScenario({ scenarioId: 'test-simple', minute: 0 });
    expect(result.instance.status).toBe('active');
    // intro (narration) est interactif : on s'y arrête
    expect(result.node.id).toBe('intro');
    expect(result.instance.nodeId).toBe('intro');
  });

  it('refuse un scénario inconnu', () => {
    expect(() => startScenario({ scenarioId: 'inconnu', minute: 0 })).toThrow(NarrativeEngineError);
  });
});

describe('moteur : advance et choice', () => {
  it('advance fait passer d\'un nœud narration au suivant', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    expect(start.node.id).toBe('intro');
    const startRevision = start.instance.revision;

    const adv = advance({ instanceId: start.instance.id, revision: startRevision, minute: 1 });
    // intro → question (choice, interactif)
    expect(adv.node.id).toBe('question');
    expect(adv.instance.revision).toBe(startRevision + 1);
  });

  it('choose applique le choix du joueur', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const startRevision = start.instance.revision;
    const adv = advance({ instanceId: start.instance.id, revision: startRevision, minute: 1 });
    expect(adv.node.id).toBe('question');

    const choice = choose({
      instanceId: adv.instance.id,
      revision: adv.instance.revision,
      choiceId: 'ask',
      minute: 2,
    });
    // question → answer (narration, interactif)
    expect(choice.node.id).toBe('answer');
  });

  it('refuse une révision obsolète (N03)', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    expect(() =>
      advance({ instanceId: start.instance.id, revision: 999, minute: 1 }),
    ).toThrow(NarrativeEngineError);
  });

  it('refuse un choix inconnu', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const adv = advance({ instanceId: start.instance.id, revision: start.instance.revision, minute: 1 });
    expect(() =>
      choose({ instanceId: adv.instance.id, revision: adv.instance.revision, choiceId: 'bidon', minute: 2 }),
    ).toThrow(NarrativeEngineError);
  });

  it('mène à l\'ending quand on choisit leave', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const adv = advance({ instanceId: start.instance.id, revision: start.instance.revision, minute: 1 });
    const choice = choose({
      instanceId: adv.instance.id,
      revision: adv.instance.revision,
      choiceId: 'leave',
      minute: 2,
    });
    // leave → end (ending)
    expect(choice.node.id).toBe('end');
    expect(choice.node.kind).toBe('ending');
  });
});

describe('moteur : conditions et adaptateurs', () => {
  it('évalue une condition predicate via adaptateur', () => {
    registerPredicate('has-clue', (_ctx, _id, args) => {
      return (args.threshold as number) !== undefined;
    });
    const ctx = makeContext();
    const result = evaluateCondition(
      { op: 'predicate', id: 'has-clue', args: { threshold: 3 } },
      ctx,
    );
    expect(result).toBe(true);
  });

  it('refuse un prédicat non enregistré', () => {
    const ctx = makeContext();
    expect(() =>
      evaluateCondition({ op: 'predicate', id: 'inconnu', args: {} }, ctx),
    ).toThrow();
  });

  it('combine les conditions all/any/not', () => {
    registerPredicate('toujours-vrai', () => true);
    registerPredicate('toujours-faux', () => false);
    const ctx = makeContext();

    const allResult = evaluateCondition(
      { op: 'all', args: [
        { op: 'predicate', id: 'toujours-vrai', args: {} },
        { op: 'not', arg: { op: 'predicate', id: 'toujours-faux', args: {} } },
      ]},
      ctx,
    );
    expect(allResult).toBe(true);

    const anyResult = evaluateCondition(
      { op: 'any', args: [
        { op: 'predicate', id: 'toujours-faux', args: {} },
        { op: 'predicate', id: 'toujours-vrai', args: {} },
      ]},
      ctx,
    );
    expect(anyResult).toBe(true);
  });
});

describe('moteur : interruption et abandon', () => {
  it('interrompt puis reprend une instance', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });

    const interrupted = interrupt({ instanceId: start.instance.id, revision: start.instance.revision });
    expect(interrupted.status).toBe('waiting');

    const resumed = resume({ instanceId: interrupted.id, revision: interrupted.revision });
    expect(resumed.status).toBe('active');
  });

  it('abandonne une instance', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const abandoned = abandon({ instanceId: start.instance.id, revision: start.instance.revision });
    expect(abandoned.status).toBe('abandoned');
  });
});

describe('moteur : checkpoints', () => {
  it('crée un checkpoint manuel', () => {
    registerScenario(makeSimpleScenario());
    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const { checkpointId } = createCheckpoint({
      instanceId: start.instance.id,
      revision: start.instance.revision,
      minute: 5,
      manual: true,
    });
    const cp = state.getCheckpoint(checkpointId);
    expect(cp).toBeDefined();
    expect(cp?.manual).toBe(true);
    expect(cp?.nodeId).toBe('intro');
  });
});

describe('visibleChoices / isChoiceEnabled', () => {
  it('filtre les choix hidden', () => {
    const scenario = makeSimpleScenario();
    scenario.nodes.question.choices!.push({
      id: 'secret',
      label: 'Choix secret',
      visibility: 'hidden',
      transition: { to: 'end' },
    });
    registerScenario(scenario);

    const start = startScenario({ scenarioId: 'test-simple', minute: 0 });
    const adv = advance({ instanceId: start.instance.id, revision: start.instance.revision, minute: 1 });
    const node = adv.node;
    const ctx = makeContext(adv.instance, getScenario('test-simple'), 1);

    const visible = visibleChoices(node, ctx);
    expect(visible.find((c) => c.id === 'secret')).toBeUndefined();
    expect(visible.find((c) => c.id === 'ask')).toBeDefined();
  });

  it('évalue enabledWhen', () => {
    registerPredicate('jamais', () => false);
    const choice = {
      id: 'c',
      label: 'Choix',
      visibility: 'explicit' as const,
      enabledWhen: { op: 'predicate' as const, id: 'jamais', args: {} },
      transition: { to: 'end' },
    };
    const ctx = makeContext();
    expect(isChoiceEnabled(choice, ctx)).toBe(false);
  });
});
