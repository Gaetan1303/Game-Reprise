import type { NarrativeInstanceDto, NarrativeJournalEntryDto } from '../../../../../packages/contracts/src/narrative.js';
import type { GameState } from '../state/types.js';
import { getScenario } from './registry.js';
import { getCurrentGraph, isChoiceEnabled, visibleChoices, type EvaluationContext } from './engine.js';
import * as narrativeState from './state.js';
import { withNarrativeRuntime } from './runtime.js';

interface NarrativeDtoOptions {
  /** Les projections de liste tolèrent un adaptateur pas encore enregistré. */
  safe?: boolean;
}

/** Projection joueur filtrée : pas de variables, bindings, pile ou corrélation secrète. */
export function narrativeDto(
  state: GameState,
  instanceId: string,
  options: NarrativeDtoOptions = {},
): NarrativeInstanceDto {
  return withNarrativeRuntime(state, () => {
    const instance = narrativeState.getInstanceOrThrow(instanceId);
    const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
    if (definition === undefined) throw new Error(`Définition narrative introuvable : ${instance.scenarioId}.`);
    const node = getCurrentGraph(definition, instance).nodes[instance.nodeId];
    if (node === undefined) throw new Error(`Nœud narratif introuvable : ${instance.nodeId}.`);
    const context: EvaluationContext = {
      instance,
      definition,
      minute: narrativeState.getLastMinute(),
    };
    let choices: NarrativeInstanceDto['choices'] = [];
    if (node.kind === 'choice') {
      try {
        choices = visibleChoices(node, context).map((choice) => ({
          id: choice.id,
          label: choice.label,
          minutes: choice.minutes ?? 0,
          enabled: isChoiceEnabled(choice, context),
        }));
      } catch (error) {
        if (!options.safe) throw error;
      }
    }
    const interactive = node.kind === 'dialogue' || node.kind === 'narration' || node.kind === 'cinematic';
    return {
      instanceId: instance.id,
      scenarioId: instance.scenarioId,
      title: definition.title ?? instance.scenarioId,
      revision: instance.revision,
      status: instance.status,
      mode: node.kind,
      presentation: node.presentation ?? null,
      choices,
      waiting: instance.wait === null ? null : {
        eventType: instance.wait.eventType,
        deadline: instance.wait.deadline ?? null,
      },
      canAdvance: instance.status === 'active' && instance.wait === null && interactive && node.transitions.length > 0,
      canChoose: instance.status === 'active' && instance.wait === null && node.kind === 'choice',
      canInterrupt: instance.status === 'active',
      canResume: instance.status === 'waiting' && instance.wait === null,
      checkpointId: instance.checkpointId,
    };
  });
}

export function narrativeInstancesDto(state: GameState): NarrativeInstanceDto[] {
  return withNarrativeRuntime(state, () =>
    narrativeState.listActiveInstances().map((instance) => narrativeDto(state, instance.id, { safe: true })), { persist: false });
}

/** Journal basé sur les connaissances publiques, jamais sur les variables internes. */
export function narrativeJournalDto(state: GameState): NarrativeJournalEntryDto[] {
  return withNarrativeRuntime(state, () =>
    narrativeState.listInstances().map((instance) => {
      const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
      if (definition === undefined) throw new Error(`Définition narrative introuvable : ${instance.scenarioId}.`);
      const node = getCurrentGraph(definition, instance).nodes[instance.nodeId];
      const objective = node?.config?.objective;
      return {
        scenarioId: instance.scenarioId,
        title: definition.title ?? instance.scenarioId,
        status: instance.status,
        nodeId: instance.nodeId,
        objective: typeof objective === 'string' ? objective : null,
        lastKnownLine: node?.presentation ?? null,
        updatedAt: instance.updatedAt,
      };
    }).sort((left, right) => right.updatedAt - left.updatedAt), { persist: false });
}
