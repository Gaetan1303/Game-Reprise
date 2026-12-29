import { isDeepStrictEqual } from 'node:util';
import type { GameState } from '../state/types.js';
import type { NarrativeInstance, Node, ScenarioDefinition, Transition } from '../narrative/types.js';
import { registerScenario, scenarioExists } from '../narrative/registry.js';
import * as narrativeState from '../narrative/state.js';
import { currentNarrativeMinute, currentGameState, withNarrativeRuntime } from '../narrative/runtime.js';
import { registerPredicate } from '../narrative/engine.js';
import {
  PROLOGUE_STEPS,
  PROLOGUE_FIRST_STEP,
  type NarrativeStep,
} from '../../../../../packages/content/src/narrative.js';
import {
  PROLOGUE_COMPLETED_FLAG,
  V04_FLAG,
  hasStoryFlag,
  narrativeObjectiveSatisfied,
} from '../systems/narrative.js';

export const PROLOGUE_NARRATIVE_SCENARIO_ID = 'prologue-campaign';
export const PROLOGUE_IDLE_NODE_ID = 'legacy-idle';

function objectiveCondition(step: NarrativeStep) {
  return step.objective === undefined ? undefined : {
    op: 'predicate' as const,
    id: 'prologue-objective-satisfied',
    args: { stepId: step.id },
  };
}

function choiceTarget(step: NarrativeStep, choiceId: string, next: string | undefined): string {
  if (next) return next;
  if (step.id === 'prologue-choice') return 'prologue-abduction';
  if (step.id === 'Q02' && choiceId === 'skip') return 'A12';
  throw new Error(`Choix legacy sans destination : ${step.id}/${choiceId}.`);
}

/** Traduit le catalogue legacy sans importer GameState dans le contenu. */
export function prologueNarrativeDefinition(): ScenarioDefinition {
  const nodes: Record<string, Node> = {};
  for (const step of Object.values(PROLOGUE_STEPS)) {
    const hasChoices = (step.choices?.length ?? 0) > 0;
    const finalStep = step.id === 'prologue-abduction' || step.id === 'F13';
    const terminal = step.next === null && !hasChoices;
    const kind = hasChoices ? 'choice' as const
      : terminal && finalStep ? 'ending' as const
        : step.mode === 'cinematic' ? 'cinematic' as const
          : step.mode === 'dialogue' ? 'dialogue' as const : 'narration' as const;
    const transitions: Transition[] = [];
    if (step.next) {
      transitions.push({ to: step.next, ...(objectiveCondition(step) ? { when: objectiveCondition(step) } : {}) });
    } else if (terminal && !finalStep) {
      transitions.push({ to: PROLOGUE_IDLE_NODE_ID, ...(objectiveCondition(step) ? { when: objectiveCondition(step) } : {}) });
    }
    nodes[step.id] = {
      id: step.id,
      kind,
      transitions,
      presentation: step.text,
      config: { speaker: step.speaker, mode: step.mode, objective: step.objective, legacyStep: true },
      ...(hasChoices ? {
        choices: step.choices!.map((choice) => ({
          id: choice.id,
          label: choice.label,
          visibility: 'explicit' as const,
          transition: { to: choiceTarget(step, choice.id, choice.next) },
        })),
      } : {}),
    };
  }
  nodes[PROLOGUE_IDLE_NODE_ID] = {
    id: PROLOGUE_IDLE_NODE_ID,
    kind: 'narration',
    transitions: [],
    config: { legacyIdle: true },
  };
  return {
    id: PROLOGUE_NARRATIVE_SCENARIO_ID,
    version: 1,
    title: 'Royaume Déchu',
    entry: PROLOGUE_FIRST_STEP,
    nodes,
    repeat: 'once',
    variables: { stepId: PROLOGUE_FIRST_STEP, v04: false },
    participants: {
      nexus: { kind: 'person', id: 'npc-nexus' },
      voice: { kind: 'person', id: 'npc-voice' },
    },
  };
}

export function ensurePrologueNarrativeRegistered(): void {
  registerPredicate('prologue-objective-satisfied', (_context, _id, args) => {
    const state = currentGameState();
    return typeof args.stepId === 'string' && state !== undefined && prologueObjectiveSatisfied(state, args.stepId);
  });
  if (!scenarioExists(PROLOGUE_NARRATIVE_SCENARIO_ID)) registerScenario(prologueNarrativeDefinition());
}

/**
 * Projection en lecture seule du prologue legacy. Elle ne rejoue aucun effet
 * métier ; les commandes legacy restent l’autorité des flags et des récompenses.
 */
export function syncPrologueNarrativeFromLegacy(state: GameState): NarrativeInstance | null {
  const started = state.narrativeStepId !== null || hasStoryFlag(state, 'PROLOGUE_STARTED');
  if (!started) return null;
  return withNarrativeRuntime(state, () => {
    ensurePrologueNarrativeRegistered();
    const definition = prologueNarrativeDefinition();
    const completed = hasStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
    const stepId = state.narrativeStepId;
    const nodeId = stepId !== null && definition.nodes[stepId] ? stepId
      : completed || stepId === null ? PROLOGUE_IDLE_NODE_ID : definition.entry;
    const status = completed ? 'completed' as const : 'active' as const;
    const variables = { stepId: nodeId, v04: hasStoryFlag(state, V04_FLAG), completed };
    let instance = narrativeState.listInstancesByScenario(PROLOGUE_NARRATIVE_SCENARIO_ID)[0];
    let created = false;
    if (instance === undefined) {
      instance = narrativeState.createInstance({
        id: `${PROLOGUE_NARRATIVE_SCENARIO_ID}:current`,
        scenarioId: PROLOGUE_NARRATIVE_SCENARIO_ID,
        scenarioVersion: 1,
        nodeId,
        graphId: PROLOGUE_NARRATIVE_SCENARIO_ID,
        variables: {},
        bindings: { ...definition.participants },
        createdAt: currentNarrativeMinute(state),
      });
      created = true;
    }
    const changed = created || instance.nodeId !== nodeId || instance.status !== status ||
      instance.graphId !== PROLOGUE_NARRATIVE_SCENARIO_ID || !isDeepStrictEqual(instance.variables, variables) ||
      instance.wait !== null;
    instance.nodeId = nodeId;
    instance.graphId = PROLOGUE_NARRATIVE_SCENARIO_ID;
    instance.status = status;
    instance.variables = variables;
    instance.wait = null;
    if (changed) narrativeState.incrementRevision(instance.id);
    narrativeState.saveInstance(instance);
    return instance;
  });
}

export function getPrologueNarrativeInstance(state: GameState): NarrativeInstance | null {
  return syncPrologueNarrativeFromLegacy(state);
}

export function prologueObjectiveSatisfied(state: GameState, stepId: string): boolean {
  const step = PROLOGUE_STEPS[stepId];
  return step !== undefined && narrativeObjectiveSatisfied(state, step);
}
