import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { ensureCityState } from '../city/state.js';
import { buildNpcChain, commitNpcChain } from '../npc/chain.js';
import { applyGlobalAction } from '../commands/global.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { narrativeDto } from '../narrative/dto.js';
import {
  getTaverniereNarrativeInstance,
  TAVERNIERE_NARRATIVE_SCENARIO_ID,
} from './taverniereNarrativeState.js';
import {
  TAVERNIERE_SEDUCTION_REQUIRED,
  taverniereQuestRoute,
  taverniereQuestStartCommand,
} from './taverniereQuest.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  ensureCityState(state);
  state.surface.position = 'city';
  state.surface.district = 'tavern';
  state.surface.knownNpcs.taverniere = 'tavern';
  state.surface.knownNpcs.joran = 'tavern';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function seduce(state: GameState): void {
  const chain = buildNpcChain(state);
  chain.state('taverniere').attachment = TAVERNIERE_SEDUCTION_REQUIRED;
  commitNpcChain(state, chain);
}

describe('Tavernière sur le moteur narratif générique', () => {
  it('exécute une route via narrative-choice et recharge le save sans double migration', () => {
    const state = readyState();
    taverniereQuestStartCommand(state);
    seduce(state);
    const instance = getTaverniereNarrativeInstance(state)!;
    expect(instance.scenarioId).toBe(TAVERNIERE_NARRATIVE_SCENARIO_ID);
    const dto = narrativeDto(state, instance.id);
    expect(dto.choices).toHaveLength(4);

    applyGlobalAction(state, 'narrative-choice', {
      instanceId: instance.id,
      revision: dto.revision,
      choiceId: 'love',
    });
    expect(taverniereQuestRoute(state)).toBe('love');
    expect(getTaverniereNarrativeInstance(state)?.nodeId).toBe('ending-love');

    const before = (JSON.parse(exportSave(state)) as { narrative: unknown }).narrative;
    const restored = restoreSave(createGameState(), exportSave(state));
    const after = (JSON.parse(exportSave(restored)) as { narrative: unknown }).narrative;
    expect(after).toEqual(before);
  });

  it('transmet slaveId à la route espionnage sans le persister dans les variables', () => {
    const state = readyState();
    taverniereQuestStartCommand(state);
    seduce(state);
    const instance = getTaverniereNarrativeInstance(state)!;
    const dto = narrativeDto(state, instance.id);
    applyGlobalAction(state, 'narrative-choice', {
      instanceId: instance.id,
      revision: dto.revision,
      choiceId: 'espionage',
      slaveId: 'slave-2',
    });
    const updated = getTaverniereNarrativeInstance(state)!;
    const result = JSON.parse(String(updated.variables.lastResult)) as { slaveId?: string };
    expect(result.slaveId).toBe('slave-2');
    expect(updated.variables.requestedSlaveId).toBeUndefined();
    expect(state.storyFlags.KNIGHT_CONTACT_OLIVIER).toBe(true);
  });
});
