import type { NarrativeInstanceDto } from '../../../../../packages/contracts/src/narrative.js';
import type { GameState } from '../state/types.js';
import { getScenario } from './registry.js';
import { isChoiceEnabled, visibleChoices, type EvaluationContext } from './engine.js';
import * as narrativeState from './state.js';
import { withNarrativeRuntime } from './runtime.js';

/** Projection joueur filtrée : pas de variables, bindings, pile ou corrélation secrète. */
export function narrativeDto(state: GameState, instanceId: string): NarrativeInstanceDto {
  return withNarrativeRuntime(state, () => {
    const instance = narrativeState.getInstanceOrThrow(instanceId);
    const definition = getScenario(instance.scenarioId, instance.scenarioVersion);
    if (definition === undefined) throw new Error(`Définition narrative introuvable : ${instance.scenarioId}.`);
    const node = definition.nodes[instance.nodeId];
    if (node === undefined) throw new Error(`Nœud narratif introuvable : ${instance.nodeId}.`);
    const context: EvaluationContext = {
      instance,
      definition,
      minute: narrativeState.getLastMinute(),
    };
    const choices = node.kind === 'choice'
      ? visibleChoices(node, context).map((choice) => ({
          id: choice.id,
          label: choice.label,
          minutes: choice.minutes ?? 0,
          enabled: isChoiceEnabled(choice, context),
        }))
      : [];
    const interactive = node.kind === 'dialogue' || node.kind === 'narration' || node.kind === 'cinematic';
    return {
      instanceId: instance.id,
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
