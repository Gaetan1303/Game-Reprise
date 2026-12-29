import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { ensureCityState } from '../city/state.js';
import { openDialogueSession } from '../dialogue/engine.js';
import { applyGlobalAction } from '../commands/global.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { narrativeDto } from '../narrative/dto.js';
import {
  getTsunadeNarrativeInstance,
  syncTsunadeNarrativeFromQuest,
  TSUNADE_NARRATIVE_SCENARIO_ID,
} from './tsunadeNarrativeState.js';
import { newTsunadeDebtState } from './tsunadeDebtState.js';
import { tsunadeQuestStartCommand } from './tsunadeDebt.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  ensureCityState(state);
  state.surface.position = 'city';
  state.surface.district = 'tavern';
  state.surface.knownNpcs.tsunade = 'tavern';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  state.dialogue = openDialogueSession(state, 'tsunade');
  return state;
}

describe('migration Tsunade vers le moteur narratif', () => {
  it('exécute un choix Tsunade via la commande générique et conserve les règles métier', () => {
    const state = readyState();
    tsunadeQuestStartCommand(state);
    const instance = getTsunadeNarrativeInstance(state)!;
    expect(instance.scenarioId).toBe(TSUNADE_NARRATIVE_SCENARIO_ID);
    const dto = narrativeDto(state, instance.id);
    expect(dto.mode).toBe('choice');
    expect(dto.choices.some(choice => choice.id === 'tsunade.c1.observe')).toBe(true);

    applyGlobalAction(state, 'narrative-choice', {
      instanceId: instance.id,
      revision: dto.revision,
      choiceId: 'tsunade.c1.observe',
    });
    expect(state.tsunadeDebt?.clues).toContain('table-pattern');
    expect(getTsunadeNarrativeInstance(state)?.nodeId).toBe('ch1.observed');
  });

  it('persiste l’activité de casino et recharge le save sans double migration', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.casino';
    state.tsunadeDebt.checkpoint = { chapter: 3, nodeId: 'ch3.casino' };
    const instance = syncTsunadeNarrativeFromQuest(state)!;
    const dto = narrativeDto(state, instance.id);
    applyGlobalAction(state, 'narrative-choice', {
      instanceId: instance.id,
      revision: dto.revision,
      choiceId: 'tsunade.c3.blackjack',
    });
    const round = state.tsunadeDebt?.casinoRound;
    expect(round).not.toBeNull();
    expect(getTsunadeNarrativeInstance(state)?.activity).toEqual(round);

    const before = (JSON.parse(exportSave(state)) as { narrative: unknown }).narrative;
    const restored = restoreSave(createGameState(), exportSave(state));
    const after = (JSON.parse(exportSave(restored)) as { narrative: unknown }).narrative;
    expect(after).toEqual(before);
    expect(restored.narrative?.instances[0]?.activity).toEqual(round);
  });

  it('conserve puis libère l’attente du combat de Kuroba', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 5;
    state.tsunadeDebt.nodeId = 'ch5.confrontation';
    state.tsunadeDebt.status = 'waiting';
    state.urbanBattle = { id: 'battle-quest', npcId: 'marraine', cause: 'quest' } as never;
    const instance = syncTsunadeNarrativeFromQuest(state)!;
    expect(instance.wait?.correlationId).toBe('battle-quest');
    expect(narrativeDto(state, instance.id).waiting?.eventType).toBe('COMBAT_RESOLVED');

    state.tsunadeDebt.status = 'completed';
    state.tsunadeDebt.chapter = 6;
    state.tsunadeDebt.nodeId = 'ch6.epilogue';
    state.urbanBattle = null;
    const resolved = syncTsunadeNarrativeFromQuest(state)!;
    expect(resolved.wait).toBeNull();
    expect(resolved.status).toBe('completed');
    expect(resolved.nodeId).toBe('ch6.epilogue');
  });
});
