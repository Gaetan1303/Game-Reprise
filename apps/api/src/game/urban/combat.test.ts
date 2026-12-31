import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { startDialogueCommand, dialogueActionCommand } from '../commands/dialogue.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleAction, leaveUrbanBattle, urbanBattleDto, urbanBattleBlockReason } from './combat.js';
import { currentDialogue } from '../dialogue/state.js';
import { triggerGuardBattle } from '../dialogue/engine.js';
import { listSlaveDtos } from '../dto/characters.js';
import { listSlaveRoomDtos } from '../dto/rooms.js';
import { applyRoomAction } from '../commands/rooms.js';
import { dungeonDto } from '../dto/dungeon.js';
import { applyGlobalAction } from '../commands/global.js';
import { ensureSinState, sinCombatDamagePercent } from '../sins/engine.js';
import { effectiveControlResistance, effectiveResistance } from '../../../../../packages/domain/src/models.js';
import { eligibleMissionAgents, syncMissions, missionRegistry } from '../missions/runtime.js';
import { startMission, missionMinute } from '../missions/engine.js';
import { contractDay, contractsDto, creditMission, manageContract, resolveUrban, settleTransfers, sinExperience } from './registry.js';
import { awaken } from '../soul/architecture.js';
import { shadowStrikeDamage } from '../systems/hero.js';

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

function won(lust = false) {
  const state = readyState();
  const urban = startUrbanBattle(state, 'villageoise');
  const npc = urban.battle.actors.find(a => a.side === 'invader')!;
  if (lust) npc.lust = npc.maxLust - 1;
  else npc.hp = 1;
  urbanBattleAction(state, { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
    action: lust ? 'lust-impulse' : 'simple-attack' });
  return state;
}

describe('combat urbain', () => {
  it('conserve le choix et la prise en charge sans chambre libre', () => {
    const state = restoreSave(createGameState(), exportSave(won()));
    const dto = urbanBattleDto(state)!;
    expect(dto.detail).toBe('hp-victory');
    expect(dto.actions.map(a => a.label)).toEqual(['Éliminer', 'Capturer']);
    expect(() => leaveUrbanBattle(state)).toThrow();
    const payload = { battleId: dto.id, revision: 1, choice: 'capture' };
    expect(() => resolveUrban(state, { ...payload, revision: 2 })).toThrow();
    const slots = state.slaveRooms;
    state.slaveRooms = [];
    applyGlobalAction(state, 'urban-resolve', payload);
    expect(state.urbanRegistry?.resolutions[0]?.transfer).toBe('waiting');
    expect(() => resolveUrban(state, payload)).toThrow();
    state.slaveRooms = slots;
    settleTransfers(state);
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.urbanBattle?.phase).toBe('resolved');
    expect(restored.urbanRegistry?.resolutions).toHaveLength(1);
    expect(restored.dungeon.characters.get('npc-villageoise')?.status).toMatch(/captured|detained/);
  });

  it('soigne une captive à 0 PV depuis sa chambre et restaure les caractéristiques manquantes', () => {
    const state = won();
    resolveUrban(state, { battleId: state.urbanBattle!.id, revision: 1, choice: 'capture' });
    leaveUrbanBattle(state);
    state.surface.position = 'helliyard';
    const captive = [...state.dungeon.slaves.values()].find(s => s.characterId === 'npc-villageoise')!;
    expect(captive.raidHp).toBe(0);
    const stats = { ...captive.stats };
    captive.stats = { might: stats.might! };
    delete captive.raidMaxHp;
    const restored = restoreSave(createGameState(), exportSave(state));
    const sheet = listSlaveDtos(restored).find(s => s.id === captive.id)!;
    expect(sheet.stats).toEqual(stats);
    expect(sheet.statTrainings).toHaveLength(6);
    expect(sheet.raidMaxHp).toBeGreaterThan(0);
    const room = listSlaveRoomDtos(restored).find(r => r.id === captive.roomId)!;
    expect(room.occupant).toMatchObject({ hp: 0, maxHp: sheet.raidMaxHp });
    const care = room.actions.find(a => a.id === 'recover-slave')!;
    expect(care.enabled).toBe(true);
    expect(sheet.actions.find(a => a.id === 'recover-slave')).toEqual(care);
    const gold = restored.dungeon.gold;
    applyRoomAction(restored, room.id, care.id, care.payload);
    expect(restored.dungeon.gold).toBe(gold - 150n);
    expect(listSlaveRoomDtos(restored).find(r => r.id === room.id)?.occupant?.hp).toBe(sheet.raidMaxHp);
    expect(restored.dungeon.slaves.get(captive.id)!.raidHp).toBe(sheet.raidMaxHp);
    expect(() => applyGlobalAction(restored, 'recover-slave', care.payload)).toThrow();
    expect(restored.dungeon.gold).toBe(gold - 150n);
  });

  it('ferme une victoire historique sans décision rétroactive, même après deux migrations', () => {
    const old = JSON.parse(exportSave(won()));
    delete old.urbanRegistry;
    delete old.urbanBattle.phase;
    delete old.urbanBattle.detail;
    const first = restoreSave(createGameState(), JSON.stringify(old));
    const second = restoreSave(createGameState(), exportSave(first));
    expect(urbanBattleDto(second)?.actions.map(a => a.id)).toEqual(['urban-leave']);
  });

  it('annule le transfert si une affectation échoue', () => {
    const state = won();
    const before = exportSave(state);
    state.services.assignment.assign = () => { throw new Error('affectation refusée'); };
    expect(() => resolveUrban(state, { battleId: state.urbanBattle!.id, revision: 1, choice: 'capture' })).toThrow(/affectation/);
    expect(exportSave(state)).toBe(before);
  });

  it('élimine seulement après décision', () => {
    const state = won();
    expect(state.npcs?.deadIds ?? []).not.toContain('villageoise');
    resolveUrban(state, { battleId: state.urbanBattle!.id, revision: 1, choice: 'execute' });
    expect(state.npcs?.deadIds).toContain('villageoise');
    expect(state.dungeon.characters.get('npc-villageoise')?.status).toBe('dead');
  });

  it('propose le recrutement sans signature automatique et permet le refus', () => {
    const state = won(true);
    expect(urbanBattleDto(state)?.detail).toBe('lust-victory');
    resolveUrban(state, { battleId: state.urbanBattle!.id, revision: 1, choice: 'decline' });
    expect(contractsDto(state)).toEqual([]);
  });

  it('prépare Spank sur une ancienne partie et respecte son retrait après deux recharges', () => {
    const state = readyState();
    state.surface.position = 'helliyard';
    state.storyFlags.PROLOGUE_DONE = true;
    awaken(state.player.soul, 'blood.vital-trace');
    state.preparedSpellIds.delete('spank');
    const reload = (source: typeof state) => restoreSave(createGameState(), exportSave(source));
    const restored = reload(reload(state));
    expect(restored.preparedSpellIds.has('spank')).toBe(true);
    applyGlobalAction(restored, 'open-sanctuary');
    applyGlobalAction(restored, 'toggle-prepared-spell', { spellId: 'spank' });
    const after = reload(reload(restored));
    expect(after.preparedSpellIds.has('spank')).toBe(false);
    after.surface.position = 'city';
    after.surface.district = 'city-streets';
    startUrbanBattle(after, 'villageoise');
    expect(urbanBattleDto(after)!.actions.some(a => a.payload?.spellId === 'spank')).toBe(false);
  });

  it('cible le PNJ avec Spank en combat urbain', () => {
    const state = readyState();
    const urban = startUrbanBattle(state, 'villageoise');
    const spell = urbanBattleDto(state)!.actions.find(action => action.payload?.spellId === 'spank')!;
    expect(spell.payload).toMatchObject({ action: 'spell', targetId: 'npc-villageoise' });
    const result = applyGlobalAction(state, 'urban-action', spell.payload);
    expect(result).toMatchObject({
      combatResult: { target: expect.any(String), lustGained: expect.any(Number) },
      actionScene: { animation: 'lust', image: expect.stringMatching(/\/acts\/spank\//) },
    });
    expect(urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!.lust).toBeGreaterThan(0);
  });

  it('déclenche la scène LUST du catalogue à la victoire', () => {
    const state = readyState();
    const urban = startUrbanBattle(state, 'villageoise');
    const npc = urban.battle.actors.find(a => a.side === 'invader')!;
    npc.lust = npc.maxLust - 1;
    const result = applyGlobalAction(state, 'urban-action', {
      battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex, action: 'lust-impulse',
    });
    expect(result).toMatchObject({ actionScene: { animation: 'lust', image: expect.stringContaining('/acts/') } });
  });

  it('crédite une mission réussie une seule fois après reprise et suspend la journée automatique', () => {
    const state = won(true);
    const id = 'npc-villageoise';
    applyGlobalAction(state, 'urban-resolve', { battleId: state.urbanBattle!.id, revision: 1, choice: 'recruit' });
    leaveUrbanBattle(state);
    state.surface.position = 'helliyard';
    for (const key of ['sign/sin/Missions', 'sin/envy']) {
      const offer = contractsDto(state)[0]!.actions.find(a => a.payload.key === key)!;
      applyGlobalAction(state, 'urban-contract', offer.payload);
    }
    const eligible = eligibleMissionAgents(state);
    expect(eligible.has(id)).toBe(true);
    const mission = startMission(missionRegistry(state), { id: 'urban-test', kind: 'local-recon',
      agentId: id, now: missionMinute(state.day, state.city.minuteOfDay), seed: 'urban' }, eligible, 3);
    mission.parameters = { ...mission.parameters, success: 100 };
    const resumed = restoreSave(createGameState(), exportSave(state));
    resumed.city.minuteOfDay += mission.parameters.minutes;
    const before = structuredClone(resumed.player.sin);
    expect(syncMissions(resumed)[0]?.outcome).toBe('success');
    const settled = restoreSave(createGameState(), exportSave(resumed));
    expect(syncMissions(settled)).toEqual([]);
    contractDay(settled);
    expect(sinExperience(settled).envy).toMatchObject({ xp: 4, activity: 0 });
    expect(settled.player.sin).toEqual(before);
  });

  it('verrouille le contrat et plafonne les crédits de mission et activité', () => {
    const state = won(true);
    resolveUrban(state, { battleId: state.urbanBattle!.id, revision: 1, choice: 'recruit' });
    leaveUrbanBattle(state);
    state.surface.position = 'helliyard';
    const action = (key: string) => contractsDto(state)[0]!.actions.find(a => a.payload.key === key)!.payload;
    const sign = action('sign/sin/Activités');
    manageContract(state, sign);
    expect(() => manageContract(state, sign)).toThrow();
    manageContract(state, action('sin/wrath'));
    state.day++;
    contractDay(state);
    contractDay(state);
    expect(sinExperience(state).wrath?.xp).toBe(2);
    for (const id of ['a','a','b','c']) creditMission(state, id, ['npc-villageoise'], state.day);
    expect(sinExperience(state).wrath?.xp).toBe(10);
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.urbanRegistry?.contracts[0]?.degree).toBe(2);
    expect(resumed.dungeon.characters.get('npc-villageoise')?.status).toBe('resident');
    state.day++;
    contractDay(state);
    manageContract(state, action('sin/pride'));
    state.day++;
    contractDay(state);
    creditMission(state, 'd', ['npc-villageoise'], state.day);
    expect(sinExperience(state).pride?.xp).toBe(3);
    const invalid = JSON.parse(exportSave(state));
    invalid.urbanRegistry.contracts[0].specialty = 'Missions';
    expect(() => restoreSave(createGameState(), JSON.stringify(invalid))).toThrow();
    manageContract(state, action('end'));
    expect(contractsDto(state)[0]?.actions).toEqual([]);
  });
  it('applique les équipements actifs au héros solo et conserve ses PV en sauvegarde', () => {
    const state = readyState();
    state.urbanCompanionId = null;
    const baseDamage = shadowStrikeDamage(state);
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'marches-sword' });
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'marches-mail' });
    expect(shadowStrikeDamage(state)).toBe(baseDamage + 2);
    startUrbanBattle(state, 'villageoise');
    const maxHp = 50 + state.player.level * 10 + state.player.stats.strength * 2 + 15;
    expect(urbanBattleDto(state)!.hero).toMatchObject({ maxHp, equipment: expect.arrayContaining([
      expect.objectContaining({ id: 'marches-mail' }), expect.objectContaining({ id: 'marches-sword' }),
    ]) });
    expect(() => applyGlobalAction(state, 'unequip-equipment', { equipmentId: 'marches-mail' })).toThrow();
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(urbanBattleDto(restored)!.hero).toMatchObject({ maxHp });
  });

  it('applique Main lourde uniquement au rang actif et sur une cible entravée', () => {
    for (const rank of [0, 1, 2, 3]) {
      const state = readyState();
      state.player.level = 10;
      state.player.skillPoints = 10;
      ensureSinState(state.player).taint.wrath = 45;
      for (let learned = 1; learned <= rank; learned += 1) {
        applyGlobalAction(state, 'sin-learn', { id: 'wrath.trunk.heavy-hand', rank: learned });
      }
      const urban = startUrbanBattle(state, 'villageoise');
      const npc = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
      npc.hp = npc.maxHp = 200;
      npc.statuses.push({ id: 'entangled', magnitude: 1, endsAt: urban.world.tick + 2 });
      const base = shadowStrikeDamage(state);
      const action = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex, action: 'attack', commandId: `hit-${rank}` };
      const expected = Math.floor(base * (100 + [0, 8, 12, 16][rank]!) / 100);
      expect(applyGlobalAction(state, 'urban-action', action)).toMatchObject({ combatResult: { damage: expected, lustGained: 0 } });
      expect(npc.hp).toBe(200 - expected);
      expect(state.player).not.toHaveProperty('hp');
      const beforeReplay = exportSave(state);
      expect(applyGlobalAction(state, 'urban-action', action)).toMatchObject({ combatResult: { damage: expected } });
      expect(exportSave(state)).toBe(beforeReplay);
    }
  });

  it('Correction débite 2 de cohérence, marque et expire après deux activations du héros', () => {
    const state = readyState();
    state.player.level = 10;
    state.player.skillPoints = 10;
    ensureSinState(state.player).taint.wrath = 45;
    for (const id of ['wrath.trunk.heavy-hand', 'wrath.correct.correction', 'wrath.correct.mark']) {
      applyGlobalAction(state, 'sin-learn', { id, rank: 1 });
    }
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    enemy.hp = enemy.maxHp = 200;
    enemy.resistances.control = 50;
    enemy.resistances.damage = 20;
    const action = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'correction', targetId: enemy.id, commandId: 'correction-1' };
    const coherence = state.player.soul.coherence;
    const beforeInvalid = exportSave(state);
    expect(() => applyGlobalAction(state, 'urban-action', { ...action, targetId: urban.companionId })).toThrow(/invalide/);
    expect(exportSave(state)).toBe(beforeInvalid);
    expect(applyGlobalAction(state, 'urban-action', action)).toMatchObject({
      combatResult: { damage: 8, lustGained: 0, statuses: ['wrath-correction', 'wrath-mark'] },
    });
    expect(state.player.soul.coherence).toBe(coherence - 2);
    expect(effectiveControlResistance(enemy, urban.world.tick)).toBe(37);
    const restored = restoreSave(createGameState(), exportSave(state));
    const beforeReplay = exportSave(restored);
    expect(applyGlobalAction(restored, 'urban-action', action)).toMatchObject({ combatResult: { damage: 8 } });
    expect(exportSave(restored)).toBe(beforeReplay);
    const resumed = restored.urbanBattle!;
    const target = resumed.battle.actors.find(actor => actor.id === enemy.id)!;
    const endTurn = () => urbanBattleAction(restored, { battleId: resumed.id, round: resumed.battle.round, turnIndex: resumed.battle.turnIndex, action: 'end-turn' });
    endTurn();
    expect(target.statuses.find(status => status.id === 'wrath-correction')?.remainingLordTurns).toBe(1);
    endTurn();
    expect(effectiveControlResistance(target, resumed.world.tick)).toBe(50);
  });

  it.each([
    { magic: 8, focus: false, rank: 1, bonus: 0, damage: 14 },
    { magic: 10, focus: false, rank: 1, bonus: 16, damage: 16 },
    { magic: 8, focus: true, rank: 1, bonus: 15, damage: 16 },
    { magic: 10, focus: true, rank: 2, bonus: 56, damage: 21 },
  ])('cumule magie, équipement et rang avant résistance ($bonus %)', ({ magic, focus, rank, bonus, damage }) => {
    const state = readyState();
    state.player.level = 10;
    state.player.stats.magic = magic;
    state.player.spellRanks['ember-bolt'] = rank;
    state.knownSpellIds.add('ember-bolt');
    state.preparedSpellIds.add('ember-bolt');
    if (focus) applyGlobalAction(state, 'equip-equipment', { equipmentId: 'nexus-focus' });
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.side === 'invader')!;
    enemy.resistances.damage = 0;
    const cast = urbanBattleDto(state)!.actions.find(a => a.payload?.spellId === 'ember-bolt')!;
    expect(cast.payload).toMatchObject({ magnitude: damage, powerBonusPercent: bonus });
    const before = enemy.hp;
    applyGlobalAction(state, 'urban-action', cast.payload);
    expect(enemy.hp).toBe(before - damage);
  });

  it('amplifie aussi la protection des sorts d’âme avec la Magie et le focaliseur', () => {
    const state = readyState();
    state.player.level = 10;
    state.player.stats.magic = 10;
    state.player.soul.coherence = 100;
    state.player.soul.prepared.push('beasts.draconic-shell');
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'nexus-focus' });
    const urban = startUrbanBattle(state, 'villageoise');
    const cast = urbanBattleDto(state)!.actions.find(a => a.payload?.spellId === 'beasts.draconic-shell')!;
    expect(cast.payload).toMatchObject({ magnitude: 5.24, powerBonusPercent: 31 });
    applyGlobalAction(state, 'urban-action', cast.payload);
    const shell = urban.battle.actors.flatMap(actor => actor.statuses).find(status => status.id === 'shell');
    expect(shell?.magnitude).toBeCloseTo(5.24);
  });

  it('respecte le rang du sort, la résistance et le refus sans nouvelle mutation en ville', () => {
    const state = readyState();
    state.player.level = 10;
    state.player.spellRanks['siren-call'] = 2;
    state.knownSpellIds.add('siren-call');
    state.preparedSpellIds.add('siren-call');
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    enemy.resistances.lust = 100;
    const action = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'spell', spellId: 'siren-call', commandId: 'resisted-cast' };
    const mana = state.player.mana;
    const hp = enemy.hp;
    const invalidBefore = exportSave(state);
    expect(() => applyGlobalAction(state, 'urban-action', { ...action, targetId: urban.companionId })).toThrow(/Cible de sort/);
    expect(exportSave(state)).toBe(invalidBefore);
    expect(applyGlobalAction(state, 'urban-action', action)).toMatchObject({ combatResult: { damage: 0, lustGained: 0, resistance: 100 } });
    expect(state.player.mana).toBe(mana - 1);
    expect(enemy.hp).toBe(hp);
    const saved = exportSave(state);
    expect(() => applyGlobalAction(state, 'urban-action', { ...action, commandId: 'another-cast' })).toThrow(/Action déjà utilisée/);
    expect(exportSave(state)).toBe(saved);
  });

  it('utilise le même bonus actif de sort en combat urbain sans toucher à la relation du PNJ', () => {
    for (const learned of [false, true]) {
      const state = readyState();
      state.player.level = 10;
      state.player.skillPoints = 10;
      state.knownSpellIds.add('siren-call');
      state.preparedSpellIds.add('siren-call');
      ensureSinState(state.player).taint.lust = 45;
      if (learned) applyGlobalAction(state, 'sin-learn', { id: 'lust.trunk.appetite' });
      const urban = startUrbanBattle(state, 'villageoise');
      const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
      enemy.lust = 0;
      enemy.resistances.lust = 0;
      dungeonDto(state);
      const npcState = structuredClone(state.npcs);
      const gain = Math.floor(22 * (learned ? 1.1 : 1));
      expect(applyGlobalAction(state, 'urban-action', {
        battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
        action: 'spell', spellId: 'siren-call', targetId: enemy.id,
      })).toMatchObject({ combatResult: { lustGained: gain, damage: 0 } });
      expect(state.npcs).toEqual(npcState);
    }
  });

  it('Bris réduit uniquement la résistance choisie et Rage applique le seuil et son plafond', () => {
    const state = readyState();
    state.player.level = 10;
    state.player.skillPoints = 10;
    ensureSinState(state.player).taint.wrath = 45;
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.trunk.heavy-hand' });
    for (let rank = 1; rank <= 3; rank += 1) applyGlobalAction(state, 'sin-learn', { id: 'wrath.break.break', rank });
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.break.carnal-rage' });
    const urban = startUrbanBattle(state, 'villageoise');
    const enemy = urban.battle.actors.find(actor => actor.id === 'npc-villageoise')!;
    enemy.hp = enemy.maxHp = 200;
    enemy.resistances = { damage: 30, control: 50, lust: 0 };
    enemy.lust = 75;
    expect(sinCombatDamagePercent(state, { lust: 24, statuses: [] }, 0)).toBe(0);
    expect(sinCombatDamagePercent(state, { lust: 25, statuses: [] }, 0)).toBe(5);
    expect(sinCombatDamagePercent(state, { lust: 125, statuses: [] }, 0)).toBe(20);
    const payload = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex,
      action: 'break', targetId: enemy.id, resistance: 'damage', commandId: 'break-1' };
    const before = exportSave(state);
    expect(() => applyGlobalAction(state, 'urban-action', { ...payload, resistance: 'lust' })).toThrow(/résistance/);
    expect(exportSave(state)).toBe(before);
    const coherence = state.player.soul.coherence;
    expect(applyGlobalAction(state, 'urban-action', payload)).toMatchObject({
      combatResult: { damage: 0, resistance: 30, resistanceAfter: 10, statuses: ['wrath-break-damage'] },
    });
    expect(state.player.soul.coherence).toBe(coherence - 3);
    expect(effectiveResistance(enemy, 'control', urban.world.tick)).toBe(50);
    const saved = exportSave(state);
    expect(applyGlobalAction(state, 'urban-action', payload)).toMatchObject({ combatResult: { resistanceAfter: 10 } });
    expect(exportSave(state)).toBe(saved);
    urbanBattleAction(state, { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex, action: 'end-turn' });
    const damage = Math.floor(shadowStrikeDamage(state) * 1.15 * 0.9);
    expect(applyGlobalAction(state, 'urban-action', { battleId: urban.id, round: urban.battle.round,
      turnIndex: urban.battle.turnIndex, action: 'attack' })).toMatchObject({ combatResult: { damage, lustGained: 0, resistance: 10 } });
  });

  it('refuse la commande de combat hors rencontre sans modifier le personnage ou ses ressources', () => {
    const state = readyState();
    state.player.level = 10;
    state.player.skillPoints = 10;
    ensureSinState(state.player).taint.wrath = 45;
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.trunk.heavy-hand' });
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.correct.correction' });
    const before = exportSave(state);
    expect(() => applyGlobalAction(state, 'sin-lust-act', { act: 'correction', targetId: 'npc-villageoise' })).toThrow();
    expect(exportSave(state)).toBe(before);
    expect(() => applyGlobalAction(state, 'urban-action', { action: 'correction', targetId: 'npc-villageoise' })).toThrow();
    expect(exportSave(state)).toBe(before);
  });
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

  describe('disponibilité : une seule source pour le bouton, la commande et les déclencheurs', () => {
    const buttonOf = (state: ReturnType<typeof readyState>) =>
      dungeonDto(state).npcs.npcs.find(npc => npc.npcId === 'villageoise')!.urbanAttackAvailable;

    it('bouton, raison de blocage et commande s’accordent quand tout est prêt', () => {
      const state = readyState();
      expect(urbanBattleBlockReason(state, 'villageoise')).toBeNull();
      expect(buttonOf(state)).toBe(true);
      expect(startUrbanBattle(state, 'villageoise').npcId).toBe('villageoise');
    });

    it('permet au héros de combattre seul si son accompagnateur devient indisponible', () => {
      const state = readyState();
      (state.dungeon.slaves.get('slave-1') as { job: string }).job = 'working';
      expect(urbanBattleBlockReason(state, 'villageoise')).toBeNull();
      expect(buttonOf(state)).toBe(true);
      const battle = startUrbanBattle(state, 'villageoise');
      expect(battle.companionId).toBeNull();
      expect(battle.battle.actors.find(actor => actor.id === 'urban-hero')?.hp).toBeGreaterThan(0);
    });

    it('un combat déjà en cours bloque le bouton comme la commande (il restait affiché avant)', () => {
      const state = readyState();
      startUrbanBattle(state, 'villageoise');
      expect(urbanBattleBlockReason(state, 'villageoise')).toMatch(/autre événement/);
      expect(buttonOf(state)).toBe(false);
      expect(() => startUrbanBattle(state, 'villageoise')).toThrow(/autre événement/);
    });
  });

  describe('appel de la garde à la porte', () => {
    function atGate() {
      const state = readyState();
      state.surface.district = 'city-gate';
      state.surface.knownNpcs.villageoise = 'city-gate';
      state.surface.knownNpcs.kaede = 'city-gate';
      startDialogueCommand(state, { npcId: 'villageoise' });
      return { state, session: currentDialogue(state)! };
    }

    it('lance le combat contre Kaede quand l’accompagnateur est prêt', () => {
      const { state, session } = atGate();
      triggerGuardBattle(state, session);
      expect(state.urbanBattle).toMatchObject({ npcId: 'kaede', cause: 'suspicion' });
    });

    it('lance un combat solo quand l’accompagnateur est indisponible', () => {
      const { state, session } = atGate();
      (state.dungeon.slaves.get('slave-1') as { job: string }).job = 'working';
      expect(() => triggerGuardBattle(state, session)).not.toThrow();
      expect(state.urbanBattle).toMatchObject({ npcId: 'kaede', companionId: null, cause: 'suspicion' });
    });

    it('peut appeler la garde depuis un autre quartier public', () => {
      const { state, session } = atGate();
      state.surface.district = 'city-streets';
      triggerGuardBattle(state, session);
      expect(state.urbanBattle).toMatchObject({ npcId: 'kaede', cause: 'suspicion', locationId: 'city-streets' });
    });
  });
});
