import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { openDialogueSession } from '../dialogue/engine.js';
import { tsunadeQuestChoiceCommand } from './tsunadeDebt.js';
import { newTsunadeDebtState } from './tsunadeDebtState.js';
import { settleTsunadeMarraineBattle } from './tsunadeDebtBattle.js';
import {
  leaveUrbanBattle,
  startUrbanBattle,
  urbanBattleAction,
  urbanBattleBlockReason,
} from '../urban/combat.js';
import { resolveUrban } from '../urban/registry.js';
import { selectUrbanCompanion } from '../urban/combat.js';

function readyState(chapter: 4 | 5 = 5) {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  ensureCityState(state);
  state.surface.position = 'city';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.tsunade = 'tavern';
  state.surface.knownNpcs.marraine = 'city-streets';
  state.tsunadeDebt = newTsunadeDebtState();
  state.tsunadeDebt.chapter = chapter;
  state.tsunadeDebt.nodeId = chapter === 4 ? 'ch4.reveal' : 'ch5.confrontation';
  state.tsunadeDebt.checkpoint = { chapter, nodeId: state.tsunadeDebt.nodeId };
  return state;
}

function choose(state: ReturnType<typeof readyState>, choiceId: string) {
  const npcId = state.tsunadeDebt?.chapter === 4 || state.tsunadeDebt?.chapter === 5 ? 'marraine' : 'tsunade';
  if (!state.dialogue || state.dialogue.status !== 'ACTIVE' || state.dialogue.targetNpcId !== npcId) {
    state.dialogue = openDialogueSession(state, npcId);
  }
  return tsunadeQuestChoiceCommand(state, { nodeId: state.tsunadeDebt!.nodeId, choiceId });
}

function startQuestBattle(state: ReturnType<typeof readyState>, withCompanion = false) {
  if (withCompanion) {
    state.surface.position = 'helliyard';
    selectUrbanCompanion(state, 'slave-1');
    state.surface.position = 'city';
  }
  choose(state, 'tsunade.c5.face-marraine');
  if (!state.urbanBattle) throw new Error('combat de quête non lancé');
  return state.urbanBattle;
}

function action(state: ReturnType<typeof readyState>, battleId: string, action: 'simple-attack' | 'end-turn' | 'flee') {
  const battle = state.urbanBattle!;
  urbanBattleAction(state, { battleId, round: battle.battle.round, turnIndex: battle.battle.turnIndex, action });
}

describe('combat de Kuroba dans la machine dequête', () => {
  it('refuse les combats génériques et les duels hors checkpoint', () => {
    const state = readyState(4);
    expect(urbanBattleBlockReason(state, 'marraine')).toMatch(/machine de quête/);
    expect(() => startUrbanBattle(state, 'marraine', 'attack')).toThrow(/machine de quête/);
    expect(() => startUrbanBattle(state, 'marraine', 'quest')).toThrow(/checkpoint/);
    expect(state.urbanBattle).toBeNull();
  });

  it('refuse une résolution quand la quête n’est plus en attente', () => {
    const state = readyState();
    const battle = startQuestBattle(state);
    state.tsunadeDebt!.status = 'active';
    expect(() => resolveUrban(state, { battleId: battle.id, revision: 1, choice: 'execute' })).toThrow(/obsolète|invalide/);
    expect(() => settleTsunadeMarraineBattle(state, 'execute')).toThrow(/rendez-vous/);
    expect(state.dungeon.characters.get('npc-marraine')?.status).not.toBe('dead');
  });

  it('revient au dialogue après une fuite et conserve le checkpoint', () => {
    const state = readyState();
    const battle = startQuestBattle(state);
    action(state, battle.id, 'flee');
    expect(state.urbanBattle?.result).toBe('fled');
    expect(state.tsunadeDebt?.status).toBe('active');
    expect(state.tsunadeDebt?.decisions.combatOutcome).toBe('fled');
    leaveUrbanBattle(state);
    expect(state.dialogue?.status).toBe('ACTIVE');
    expect(state.dialogue?.targetNpcId).toBe('marraine');
    expect(state.tsunadeDebt?.nodeId).toBe('ch5.confrontation');
  });

  it('revient au dialogue après une défaite sans bloquer la campagne', () => {
    const state = readyState();
    const battle = startQuestBattle(state, true);
    const ally = battle.battle.actors.find(actor => actor.id === 'slave-1')!;
    ally.hp = 1;
    action(state, battle.id, 'end-turn');
    expect(state.urbanBattle?.result).toBe('defeat');
    expect(state.tsunadeDebt?.status).toBe('active');
    leaveUrbanBattle(state);
    expect(state.dialogue?.status).toBe('ACTIVE');
    expect(state.dialogue?.targetNpcId).toBe('marraine');
    expect(state.tsunadeDebt?.nodeId).toBe('ch5.confrontation');
  });

  it('conclut la quête après la victoire et rouvre une conversation avec Tsunade', () => {
    const state = readyState();
    const battle = startQuestBattle(state, true);
    const enemy = battle.battle.actors.find(actor => actor.id === 'npc-marraine')!;
    enemy.hp = 1;
    action(state, battle.id, 'simple-attack');
    expect(state.urbanBattle?.result).toBe('victory');
    resolveUrban(state, { battleId: battle.id, revision: 1, choice: 'execute' });
    expect(state.tsunadeDebt?.status).toBe('completed');
    expect(state.tsunadeDebt?.nodeId).toBe('ch6.epilogue');
    leaveUrbanBattle(state);
    expect(state.dialogue?.status).toBe('ACTIVE');
    expect(state.dialogue?.targetNpcId).toBe('tsunade');
  });

  it('réconcilie un ancien combat générique avec la conclusion de la quête', () => {
    const state = readyState(4);
    state.tsunadeDebt!.status = 'completed';
    const battle = startUrbanBattle(state, 'marraine', 'attack');
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 5;
    state.tsunadeDebt.nodeId = 'ch5.confrontation';
    state.tsunadeDebt.checkpoint = { chapter: 5, nodeId: 'ch5.confrontation' };
    const enemy = battle.battle.actors.find(actor => actor.id === 'npc-marraine')!;
    enemy.hp = 1;
    action(state, battle.id, 'simple-attack');
    expect(state.urbanBattle?.result).toBe('victory');
    resolveUrban(state, { battleId: battle.id, revision: 1, choice: 'execute' });
    expect(state.tsunadeDebt?.status).toBe('completed');
    expect(state.tsunadeDebt?.nodeId).toBe('ch6.epilogue');
    leaveUrbanBattle(state);
    expect(state.urbanBattle).toBeNull();
  });

  it('referme la quête secrète si la Marraine disparaît pendant l’avarice', () => {
    const state = readyState();
    const quest = state.tsunadeDebt!;
    quest.chapter = 6;
    quest.nodeId = 'ch6.greed';
    quest.route = 'domination';
    quest.decisions.resolution = 'domination';
    quest.decisions.secretQuest = 'active';
    const marraine = state.dungeon.characters.get('npc-marraine')!;
    marraine.status = 'dead';
    state.npcs = { ...state.npcs, deadIds: [...(state.npcs?.deadIds ?? []), 'marraine'] } as never;
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.tsunadeDebt?.status).toBe('completed');
    expect(restored.tsunadeDebt?.decisions.secretQuest).toBe('completed');
    expect(restored.storyFlags.SIN_QUEST_IV_GREED_REFUSED).toBe(true);
  });

  it('ne laisse pas une Marraine disparue bloquer la reprise de sauvegarde', () => {
    const state = readyState();
    const marraine = state.dungeon.characters.get('npc-marraine')!;
    marraine.status = 'dead';
    state.npcs = { ...state.npcs, deadIds: [...(state.npcs?.deadIds ?? []), 'marraine'] } as never;
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.tsunadeDebt?.status).toBe('completed');
    expect(restored.tsunadeDebt?.chapter).toBe(6);
    expect(restored.tsunadeDebt?.nodeId).toBe('ch6.epilogue');
  });
});
