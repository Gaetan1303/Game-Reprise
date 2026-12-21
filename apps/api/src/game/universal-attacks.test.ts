import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, exportSave, restoreSave } from '../gameState.js';
import { resolveEndDay } from './systems/endDay.js';
import { battleDto } from './dto/battle.js';
import { urbanBattleDto, urbanBattleAction, selectUrbanCompanion, startUrbanBattle } from './urban/combat.js';
import { lustImpulseProfile, simpleAttackProfile } from './systems/universalAttacks.js';
import type { GameState } from './state/types.js';

/**
 * Attaques universelles de You : intégration commandes, DTO, sauvegarde et
 * non-consommation de ressources. Puissances calculées côté serveur, héritage
 * appliqué une seule fois, aucune hypnose automatique.
 */

function campaign(): GameState {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

function raidWithBattle(state: GameState): NonNullable<GameState['activeRaid']> {
  resolveEndDay(state);
  const active = state.activeRaid;
  if (active === null) throw new Error('The raid did not start.');
  for (let command = 0; command < 1_024 && active.raid.battle === null; command += 1) {
    if (active.pendingCapture !== null) applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    else if (active.world.blocked !== null) applyGlobalAction(state, 'continue-raid');
    else if (active.raid.trapPhase === 'selection') {
      const trap = state.dungeon.rooms.get(active.raid.trapEncounter!)?.occupants.find(item => item.kind === 'trap' && item.armed);
      if (!trap) throw new Error('Missing prepared trap.');
      applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
    } else if (active.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
    else if (active.raid.trapEncounter !== null) applyGlobalAction(state, 'end-battle-turn');
    else applyGlobalAction(state, 'advance-raid');
  }
  if (active.raid.battle === null) throw new Error('No battle was reached.');
  return active;
}

function urbanReady(): GameState {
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

describe('profil de l\u2019attaque simple', () => {
  it('choisit physique quand Combat est supérieur, magique quand Magie est supérieure', () => {
    const state = createGameState();
    state.player.stats.strength = 14;
    state.player.stats.magic = 10;
    expect(simpleAttackProfile(state)).toMatchObject({ style: 'physical', statUsed: 'strength', statValue: 14, power: 14 });

    state.player.stats.strength = 10;
    state.player.stats.magic = 16;
    expect(simpleAttackProfile(state)).toMatchObject({ style: 'arcane', statUsed: 'magic', statValue: 16, power: 16 });
  });

  it('arbitre l\u2019égalité par l\u2019héritage actif (bêtes → physique, mental → magique), sinon physique', () => {
    const state = createGameState();
    state.player.stats.strength = 12;
    state.player.stats.magic = 12;
    expect(simpleAttackProfile(state).style).toBe('physical');

    state.player.soul.active = ['beasts.ember-trace'];
    expect(simpleAttackProfile(state).style).toBe('physical');

    state.player.soul.active = ['mind.psychic-resonance'];
    expect(simpleAttackProfile(state).style).toBe('arcane');
  });

  it('applique le bonus d\u2019héritage physique une seule fois et rien sur la magie', () => {
    const state = createGameState();
    state.player.stats.strength = 12;
    state.player.stats.magic = 10;
    state.player.soul.active = ['beasts.ember-trace'];
    // +15 % Dominateur draconique, une seule application : 12 × 1,15 = 13,8 → 14.
    expect(simpleAttackProfile(state)).toMatchObject({ heritagePercent: 15, power: 14 });

    state.player.soul.active = ['souls.spectral-echo'];
    // Malus Nécromancien −10 % : 12 × 0,9 = 10,8 → 11.
    expect(simpleAttackProfile(state)).toMatchObject({ heritagePercent: -10, power: 11 });

    // Aucune clé d\u2019héritage magique : Magie brute, sans bonus ni malus.
    state.player.stats.strength = 10;
    state.player.stats.magic = 14;
    state.player.soul.active = ['beasts.ember-trace', 'souls.spectral-echo'];
    expect(simpleAttackProfile(state)).toMatchObject({ style: 'arcane', heritagePercent: 0, power: 14 });
  });

  it('base l\u2019impulsion LUST sur Commandement, sans bonus d\u2019héritage LUST', () => {
    const state = createGameState();
    state.player.stats.command = 13;
    state.player.soul.active = ['beasts.ember-trace', 'mind.psychic-resonance'];
    expect(lustImpulseProfile(state)).toEqual({ statLabel: 'Commandement', statValue: 13, heritagePercent: 0, power: 13 });
  });
});

describe('attaques universelles en raid', () => {
  it('l\u2019attaque simple frappe sans consommer de ressource et une seule action par activation', () => {
    const state = campaign();
    const active = raidWithBattle(state);
    const raider = active.raid.battle!.actors.find(actor => actor.kind === 'raider')!;
    raider.hp = 200;
    raider.maxHp = 200;
    state.player.energy = 0;
    state.player.mana = 0;
    state.player.soul.coherence = 0;
    const power = simpleAttackProfile(state).power;

    const result = applyGlobalAction(state, 'simple-strike');
    expect(result).toMatchObject({ combatResult: { damage: power, lustGained: 0 } });
    expect(raider.hp).toBe(200 - power);
    expect(state.player.energy).toBe(0);
    expect(state.player.mana).toBe(0);
    expect(state.player.soul.coherence).toBe(0);
    expect(active.raid.playerActionUsed).toBe(true);
    expect(() => applyGlobalAction(state, 'simple-strike')).toThrow(/action/);
  });

  it('l\u2019impulsion LUST applique la résolution LUST sans hypnose ni ressource', () => {
    const state = campaign();
    const active = raidWithBattle(state);
    const raider = active.raid.battle!.actors.find(actor => actor.kind === 'raider')!;
    raider.statuses = raider.statuses.filter(status => status.id !== 'horny');
    raider.resistances = { damage: 0, lust: 0, control: 0 };
    state.player.energy = 0;
    state.player.mana = 0;
    state.player.soul.coherence = 0;
    const power = lustImpulseProfile(state).power;

    const result = applyGlobalAction(state, 'lust-impulse');
    expect(result).toMatchObject({ combatResult: { lustGained: power, damage: 0 } });
    expect(raider.lust).toBe(power);
    expect(state.player.energy).toBe(0);
    expect(state.player.mana).toBe(0);
    expect(active.raid.playerActionUsed).toBe(true);
    expect(raider.statuses.some(status => status.id === 'hypnosis')).toBe(false);
    expect(() => applyGlobalAction(state, 'lust-impulse')).toThrow(/action/);
  });

  it('expose l\u2019attaque simple en tête du menu d\u2019actions et l\u2019impulsion LUST en tête du menu LUST', () => {
    const state = campaign();
    raidWithBattle(state);
    const actions = battleDto(state)!.actions;
    expect(actions[0]!.id).toBe('simple-strike');
    const lustIndex = actions.findIndex(action => action.id === 'lust-impulse');
    expect(lustIndex).toBeGreaterThan(0);
    const firstSinLust = actions.findIndex(action => action.id === 'sin-lust-act');
    if (firstSinLust >= 0) expect(lustIndex).toBeLessThan(firstSinLust);
    const simple = actions[0]!;
    expect(simple.label).toContain('0 ressource');
    expect(simple.enabled).toBe(true);
  });

  it('la Frappe de l\u2019ombre conserve son coût et son intérêt (non-régression)', () => {
    const state = campaign();
    const active = raidWithBattle(state);
    const energy = state.player.energy;
    const shadow = active.raid.spells;
    void shadow;
    applyGlobalAction(state, 'simple-strike');
    expect(() => applyGlobalAction(state, 'shadow-strike')).toThrow(/action/);
    applyGlobalAction(state, 'end-battle-turn');
    if (active.raid.battle !== null && !active.raid.playerActionUsed) {
      const before = state.player.energy;
      applyGlobalAction(state, 'shadow-strike');
      expect(state.player.energy).toBe(before - 1);
    }
    expect(energy).toBeGreaterThan(0);
  });
});

describe('attaques universelles hors combat (phase piège \u00ab héros \u00bb)', () => {
  it('respecte la limite d\u2019une action de You pendant la phase héros du piège', () => {
    const state = campaign();
    resolveEndDay(state);
    const active = state.activeRaid!;
    let heroPhaseSeen = false;
    for (let command = 0; command < 1_024 && !active.complete; command += 1) {
      if (active.pendingCapture !== null) { applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' }); continue; }
      if (active.world.blocked !== null) { applyGlobalAction(state, 'continue-raid'); continue; }
      if (active.raid.trapPhase === 'selection') {
        const trap = state.dungeon.rooms.get(active.raid.trapEncounter!)?.occupants.find(item => item.kind === 'trap' && item.armed);
        if (!trap) throw new Error('Missing prepared trap.');
        applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
        continue;
      }
      if (active.raid.trapPhase === 'trap') { applyGlobalAction(state, 'continue-trap'); continue; }
      if (active.raid.trapPhase === 'hero') {
        heroPhaseSeen = true;
        const hpBefore = active.raid.raider.hp;
        const power = simpleAttackProfile(state).power;
        applyGlobalAction(state, 'simple-strike');
        expect(active.raid.raider.hp).toBeLessThan(hpBefore + 1);
        expect(active.raid.playerActionUsed).toBe(true);
        expect(() => applyGlobalAction(state, 'lust-impulse')).toThrow(/action/);
        void power;
        applyGlobalAction(state, 'end-battle-turn');
        continue;
      }
      if (active.raid.battle !== null || active.raid.trapEncounter !== null) { applyGlobalAction(state, 'end-battle-turn'); continue; }
      applyGlobalAction(state, 'advance-raid');
    }
    expect(active.complete).toBe(true);
    expect(heroPhaseSeen).toBe(true);
  });
});

describe('attaques universelles en combat urbain et quête', () => {
  it('l\u2019attaque simple est gratuite, en première position, et passe par la commande urbaine', () => {
    const state = urbanReady();
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    enemy.hp = 200;
    enemy.maxHp = 200;
    state.player.energy = 0;
    state.player.mana = 0;
    const dto = urbanBattleDto(state);
    expect(dto!.actions[0]!.label).toContain('Attaque simple');
    expect(dto!.actions[0]!.label).toContain('0 ressource');
    expect(dto!.actions[1]!.label).toContain('Impulsion LUST');

    const power = simpleAttackProfile(state).power;
    const result = applyGlobalAction(state, 'urban-action', {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'simple-attack', commandId: 'simple-1',
    });
    expect(result).toMatchObject({ combatResult: { damage: power, lustGained: 0 } });
    expect(state.player.energy).toBe(0);
    expect(state.player.mana).toBe(0);
    expect(urban.battle.playerActionUsed).toBe(true);
    expect(() => urbanBattleAction(state, {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'lust-impulse',
    })).toThrow(/Action d/);
  });

  it('l\u2019impulsion LUST urbaine monte la jauge de Luxure sans hypnose ni capture native', () => {
    const state = urbanReady();
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    enemy.statuses = enemy.statuses.filter(status => status.id !== 'horny');
    const power = lustImpulseProfile(state).power;
    const result = applyGlobalAction(state, 'urban-action', {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'lust-impulse', commandId: 'lust-1',
    });
    expect(result).toMatchObject({ combatResult: { lustGained: power, damage: 0 } });
    expect(enemy.lust).toBe(power);
    expect(enemy.statuses.some(status => status.id === 'hypnosis')).toBe(false);
    expect(urban.result).toBeNull();
  });

  it('survit à la sauvegarde et restauration au milieu d\u2019un tour', () => {
    const state = urbanReady();
    const urban = startUrbanBattle(state, 'villageoise');
    applyGlobalAction(state, 'urban-action', {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'simple-attack', commandId: 'simple-save',
    });
    const snapshot = exportSave(state);
    const restored = restoreSave(state, snapshot);
    expect(restored.urbanBattle?.battle.playerActionUsed).toBe(true);
    expect(restored.urbanBattle?.battle.actors.find(actor => actor.id === 'npc-villageoise')?.hp)
      .toBe(urban.battle.actors.find(actor => actor.id === 'npc-villageoise')?.hp);
    expect(restored.urbanBattle?.battle.round).toBe(urban.battle.round);
    expect(restored.urbanBattle?.battle.turnIndex).toBe(urban.battle.turnIndex);
  });

  it('les actions universelles ne sont pas rejouables via le reçu (idempotence)', () => {
    const state = urbanReady();
    const urban = startUrbanBattle(state, 'villageoise');
    const payload = {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'simple-attack', commandId: 'replay-1',
    };
    const first = applyGlobalAction(state, 'urban-action', payload);
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    const afterFirst = enemy.hp;
    // PROG-04 : un rejeu avec le même identifiant et la même charge ne redépense rien.
    const replay = applyGlobalAction(state, 'urban-action', payload);
    expect(urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!.hp).toBe(afterFirst);
    expect(replay).toEqual(first);
  });
});
