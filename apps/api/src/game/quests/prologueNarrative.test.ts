import { beforeEach, describe, expect, it } from 'vitest';
import { PROLOGUE_STEPS } from '../../../../../packages/content/src/narrative.js';
import { createGameState } from '../state/factory.js';
import { clearRegistry } from '../narrative/registry.js';
import { clearAdapters } from '../narrative/engine.js';
import * as narrativeState from '../narrative/state.js';
import { validateScenario } from '../narrative/validation.js';
import { narrativeDto } from '../narrative/dto.js';
import { narrativeAdvanceCommand, narrativeStartCommand } from '../commands/narrative.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import {
  PROLOGUE_IDLE_NODE_ID,
  PROLOGUE_NARRATIVE_SCENARIO_ID,
  prologueNarrativeDefinition,
  syncPrologueNarrativeFromLegacy,
} from './prologueNarrativeState.js';

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  narrativeState.clearAll();
});

describe('projection déclarative du prologue', () => {
  it('traduit tous les Steps legacy avec des références valides', () => {
    const definition = prologueNarrativeDefinition();

    expect(validateScenario(definition)).toEqual({ valid: true, issues: [] });
    for (const stepId of Object.keys(PROLOGUE_STEPS)) expect(definition.nodes[stepId]).toBeDefined();
    expect(definition.nodes['prologue-choice']?.choices?.map((choice) => choice.id))
      .toEqual(['pragmatic', 'investigate']);
    expect(definition.nodes['prologue-choice']?.choices?.[0]?.transition.to).toBe('prologue-abduction');
    expect(definition.nodes[PROLOGUE_IDLE_NODE_ID]).toBeDefined();
  });

  it('synchronise la position et les connaissances sans exposer les variables', () => {
    const state = createGameState();
    state.setupComplete = true;
    state.storyFlags.PROLOGUE_STARTED = true;
    state.narrativeStepId = 'prologue-awakening';

    const instance = syncPrologueNarrativeFromLegacy(state)!;
    const dto = narrativeDto(state, instance.id);

    expect(instance.scenarioId).toBe(PROLOGUE_NARRATIVE_SCENARIO_ID);
    expect(dto.presentation).toBe(PROLOGUE_STEPS['prologue-awakening'].text);
    expect(JSON.stringify(dto)).not.toContain('variables');
    expect(JSON.stringify(dto)).not.toContain('bindings');

    state.narrativeStepId = 'prologue-choice';
    const choiceInstance = syncPrologueNarrativeFromLegacy(state)!;
    expect(narrativeDto(state, choiceInstance.id).choices.map((choice) => choice.id))
      .toEqual(['pragmatic', 'investigate']);

    state.storyFlags.PROLOGUE_DONE = true;
    state.narrativeStepId = null;
    const completed = syncPrologueNarrativeFromLegacy(state)!;
    expect(completed.status).toBe('completed');
    expect(completed.nodeId).toBe(PROLOGUE_IDLE_NODE_ID);

    const before = (JSON.parse(exportSave(state)) as { narrative: unknown }).narrative;
    const restored = restoreSave(createGameState(), exportSave(state));
    const after = (JSON.parse(exportSave(restored)) as { narrative: unknown }).narrative;
    expect(after).toEqual(before);
    expect(restored.narrative?.instances.filter((entry) => entry.scenarioId === PROLOGUE_NARRATIVE_SCENARIO_ID)).toHaveLength(1);
  });

  it('refuse aussi la mutation après rechargement dans une session fraîche', () => {
    const state = createGameState();
    state.setupComplete = true;
    state.storyFlags.PROLOGUE_STARTED = true;
    state.narrativeStepId = 'prologue-awakening';
    const instance = syncPrologueNarrativeFromLegacy(state)!;
    const restored = restoreSave(createGameState(), exportSave(state));
    narrativeState.clearAll();

    expect(() => narrativeAdvanceCommand(restored, { instanceId: instance.id, revision: instance.revision }))
      .toThrow('lecture seule');
  });

  it('refuse de démarrer une seconde instance générique du prologue', () => {
    const state = createGameState();
    expect(() => narrativeStartCommand(state, { scenarioId: PROLOGUE_NARRATIVE_SCENARIO_ID }))
      .toThrow('commandes legacy');
  });
});
