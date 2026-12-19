import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { startDialogueCommand, dialogueActionCommand } from '../commands/dialogue.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleAction, leaveUrbanBattle, urbanBattleDto } from './combat.js';
import { applyGlobalAction } from '../commands/global.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.name = 'You';
  const slave = state.dungeon.slaves.get('slave-1')!;
  slave.job = 'idle';
  selectUrbanCompanion(state, slave.id);
  state.surface.position = 'city';
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.villageoise = 'city-streets';
  state.surface.visited.push('city');
  return state;
}

describe('combat urbain', () => {
  it('impose un accompagnateur disponible choisi à Helliyard', () => {
    const state = createGameState();
    state.setupComplete = true;
    expect(() => selectUrbanCompanion(state, 'unknown')).toThrow();
    selectUrbanCompanion(state, 'slave-1');
    expect(state.urbanCompanionId).toBe('slave-1');
    state.surface.position = 'city';
    expect(() => selectUrbanCompanion(state, 'slave-1')).toThrow();
  });

  it('crée héros, esclave et PNJ avec initiative, puis refuse une commande obsolète', () => {
    const state = readyState();
    const urban = startUrbanBattle(state, 'villageoise');
    expect(urban.battle.turnOrder).toHaveLength(3);
    expect(urban.battle.actors.map(actor => actor.id)).toEqual(['slave-1', 'npc-villageoise']);
    expect(state.player).not.toHaveProperty('hp');
    const dto = urbanBattleDto(state)!;
    expect(dto.actions.some(action => action.label === 'Fuir')).toBe(true);
    const oldEnergy = state.player.energy;
    expect(() => urbanBattleAction(state, { battleId: urban.id, round: 99, turnIndex: urban.battle.turnIndex, action: 'attack' })).toThrow();
    expect(state.player.energy).toBe(oldEnergy);
  });

  it('résout victoire et défaite par le moteur sans donner de PV au héros', () => {
    const victoryState = readyState();
    const victory = startUrbanBattle(victoryState, 'villageoise');
    const npc = victory.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    npc.hp = 1;
    urbanBattleAction(victoryState, { battleId: victory.id, round: victory.battle.round, turnIndex: victory.battle.turnIndex, action: 'attack' });
    expect(victory.result).toBe('victory');
    expect(victoryState.player).not.toHaveProperty('hp');

    const defeatState = readyState();
    const defeat = startUrbanBattle(defeatState, 'villageoise');
    const ally = defeat.battle.actors.find(actor => actor.id === 'slave-1')!;
    ally.hp = 1;
    urbanBattleAction(defeatState, { battleId: defeat.id, round: defeat.battle.round, turnIndex: defeat.battle.turnIndex, action: 'end-turn' });
    expect(defeat.result).toBe('defeat');
    expect(defeatState.dungeon.slaves.get('slave-1')?.raidHp).toBe(0);
  });

  it('reprend le même tour depuis la sauvegarde et n’applique la conséquence qu’une fois', () => {
    const state = readyState();
    const urban = startUrbanBattle(state, 'villageoise');
    const saved = exportSave(state);
    const restored = restoreSave(state, saved);
    expect(restored.activeView).toBe('urban-combat');
    expect(restored.urbanBattle?.battle.turnOrder).toEqual(urban.battle.turnOrder);
    const resumed = restored.urbanBattle!;
    const command = { battleId: resumed.id, round: resumed.battle.round, turnIndex: resumed.battle.turnIndex, action: 'flee' };
    urbanBattleAction(restored, command);
    expect(resumed.result).toBe('fled');
    const heat = restored.searchHeat;
    expect(() => urbanBattleAction(restored, command)).toThrow();
    expect(restored.searchHeat).toBe(heat);
    leaveUrbanBattle(restored);
    expect(restored.activeView).toBe('town');
    expect(() => leaveUrbanBattle(restored)).toThrow();
  });

  it('rejette une sauvegarde de combat dont la cible ne correspond plus au PNJ', () => {
    const state = readyState();
    startUrbanBattle(state, 'villageoise');
    const invalid = JSON.parse(exportSave(state));
    invalid.urbanBattle.battle.actors = invalid.urbanBattle.battle.actors.filter((actor: { id: string }) => actor.id !== 'npc-villageoise');
    expect(() => restoreSave(state, JSON.stringify(invalid))).toThrow(/Combat urbain invalide/);
  });

  it('bascule un dialogue hostile en combat sans garder le dialogue actif', () => {
    const state = readyState();
    const dialogue = startDialogueCommand(state, { npcId: 'villageoise' }).dialogue;
    const result = dialogueActionCommand(state, { dialogueId: dialogue.dialogueId, revision: dialogue.revision, actionId: 'attack' });
    expect(result.dialogue).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.urbanBattle?.cause).toBe('hostile-dialogue');
  });

  it('raccorde les commandes API et refuse la navigation pendant le combat', () => {
    const state = readyState();
    const result = applyGlobalAction(state, 'urban-start', { npcId: 'villageoise' });
    expect(result?.dungeon?.view).toBe('urban-combat');
    expect(() => applyGlobalAction(state, 'open-world-map')).toThrow(/combat urbain/i);
    const battle = state.urbanBattle!;
    applyGlobalAction(state, 'urban-action', { battleId: battle.id, round: battle.battle.round, turnIndex: battle.battle.turnIndex, action: 'flee' });
    expect(state.urbanBattle?.result).toBe('fled');
    applyGlobalAction(state, 'urban-leave');
    expect(state.activeView).toBe('town');
  });
});
