import { describe, expect, it } from 'vitest';
import { gamePhaseOf } from './game/lifecycle/gamePhase.js';
import { applyCityCommand } from './game/city/commands.js';
import { cityEventById } from '../../../packages/content/src/index.js';
import {
  amenityDetailDto,
  amenitiesDto,
  applyGlobalAction,
  applyRoomAction,
  createGameState,
  dungeonDto,
  exportSave,
  getRaidReport,
  listDungeonRoomDtos,
  listRaidReports,
  listSlaveDtos,
  listSlaveRoomDtos,
  resolveEndDay,
  restoreSave,
  townDto,
  townLocationDto,
} from './gameState.js';
import { sumLedger } from '../../../packages/domain/src/services.js';
import { ensureSinState } from './game/sins/engine.js';
import { SIN_TAINT_GAINS } from '../../../packages/content/src/index.js';
import { invasionThreatBudget, raiderThreatCost } from '../../../packages/domain/src/invasion.js';
import { TRAP_COSTS } from './game/state/definitions.js';
import { addMaterials } from './game/systems/materials.js';
import type { DomainEvent } from '../../../packages/sim/src/world.js';

function eventIsForRoom(event: DomainEvent, type: string, roomId: string): boolean {
  const payload = event.payload;
  return (
    event.type === type &&
    typeof payload === 'object' &&
    payload !== null &&
    'roomId' in payload &&
    payload.roomId === roomId
  );
}

function startReadyGame(state: ReturnType<typeof createGameState>): void {
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', {signatureId:'blood.vital-trace'});
}

/** Fixe la réserve du domaine à `total` matériaux nommés (réserve unique nominative). */
function grantMaterials(state: ReturnType<typeof createGameState>, total: number): void {
  state.domainInventory.stacks = [];
  state.dungeon.materials = 0;
  addMaterials(state, total);
}

function travelTo(state: ReturnType<typeof createGameState>, destination: string): void {
  if (state.narrativeStepId !== null) applyGlobalAction(state, 'skip-tutorial');
  applyGlobalAction(state, 'open-world-map');
  applyGlobalAction(state, 'world-travel', { destination, requestId: `test-${destination}-${state.city.revision}` });
}

function visitTown(state: ReturnType<typeof createGameState>): void {
  if (state.surface.position === 'city') applyGlobalAction(state, 'back-to-town');
  else travelTo(state, 'city');
}

function startSpankRaid(state: ReturnType<typeof createGameState>): void {
  state.knownSpellIds.add('spank');
  state.preparedSpellIds.add('spank');
  startReadyGame(state);
  resolveEndDay(state);
  applyGlobalAction(state, 'advance-raid');
}

function finishActiveRaid(state: ReturnType<typeof createGameState>): void {
  for (let command = 0; command < 1_024; command += 1) {
    const active = state.activeRaid;
    if (active?.complete) {
      return;
    }
    if (active?.pendingCapture !== null && active?.pendingCapture !== undefined) {
      applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    } else if (active?.raid.trapEncounter !== null) {
      finishTrapEncounter(state);
    } else if (active?.raid.battle !== null) {
      applyGlobalAction(state, 'end-battle-turn');
    } else {
      applyGlobalAction(state, active?.world.blocked === null ? 'advance-raid' : 'continue-raid');
    }
  }
  throw new Error('Raid did not finish within the test command bound.');
}

function finishTrapEncounter(state: ReturnType<typeof createGameState>): void {
  const active = state.activeRaid;
  if (!active || active.raid.trapEncounter === null) return;
  if ((active.raid.trapPhase ?? 'selection') === 'selection') {
    const room = state.dungeon.rooms.get(active.raid.trapEncounter);
    const trap = room?.occupants.find(item => item.kind === 'trap' && item.armed);
    if (!trap) throw new Error('Expected an armed trap in the test fixture.');
    applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
  }
  if (state.activeRaid?.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
  if (state.activeRaid?.raid.trapPhase === 'hero') applyGlobalAction(state, 'end-battle-turn');
  if (state.activeRaid?.raid.trapPhase === 'result' && !state.activeRaid.complete) applyGlobalAction(state, 'end-battle-turn');
}

function finishTrapOrBattleTurn(state: ReturnType<typeof createGameState>): void {
  if (state.activeRaid?.raid.trapEncounter !== null) finishTrapEncounter(state);
  else applyGlobalAction(state, 'end-battle-turn');
}

function prepareHeroTrapTurn(state: ReturnType<typeof createGameState>): void {
  const active = state.activeRaid;
  if (!active || active.raid.trapEncounter === null) return;
  if ((active.raid.trapPhase ?? 'selection') === 'selection') {
    const trap = state.dungeon.rooms.get(active.raid.trapEncounter)?.occupants.find(item => item.kind === 'trap' && item.armed);
    if (!trap) throw new Error('Expected an armed trap in the test fixture.');
    applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
  }
  if (state.activeRaid?.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
}

it('saves and restores every trap encounter phase without another trigger', () => {
  const state = createGameState();
  startReadyGame(state);
  resolveEndDay(state);
  applyGlobalAction(state, 'advance-raid');
  const restore = () => restoreSave(createGameState(), exportSave(state));
  expect(restore().activeRaid?.raid.trapPhase).toBe('selection');
  const trapId = state.dungeon.rooms.get('floor-1')?.occupants.find(item => item.kind === 'trap')?.id;
  expect(trapId).toBeTruthy();
  applyGlobalAction(state, 'trigger-trap', { trapId });
  expect(restore().activeRaid?.raid.trapPhase).toBe('trap');
  expect(() => applyGlobalAction(state, 'trigger-trap', { trapId })).toThrow();
  const blockedTurn = {
    gold: state.dungeon.gold,
    mana: state.player.mana,
    energy: state.player.energy,
    version: state.dungeon.version,
    events: state.activeRaid?.world.events.length,
  };
  expect(() => applyGlobalAction(state, 'end-battle-turn')).toThrow('Continue the trap turn');
  expect(state.dungeon.gold).toBe(blockedTurn.gold);
  expect(state.player.mana).toBe(blockedTurn.mana);
  expect(state.player.energy).toBe(blockedTurn.energy);
  expect(state.dungeon.version).toBe(blockedTurn.version);
  expect(state.activeRaid?.world.events.length).toBe(blockedTurn.events);
  applyGlobalAction(state, 'continue-trap');
  expect(restore().activeRaid?.raid.trapPhase).toBe('hero');
  applyGlobalAction(state, 'end-battle-turn');
  const resumed = restore();
  expect(resumed.activeRaid?.raid.trapPhase).toBe('result');
  expect(resumed.activeRaid?.world.events.filter(item => item.type === 'TRAP_TRIGGERED')).toHaveLength(1);
});
it('migrates a pre-rework trap save from selection and from an already consumed trap', () => {
  const state = createGameState();
  startReadyGame(state);
  resolveEndDay(state);
  applyGlobalAction(state, 'advance-raid');
  const legacySelection = exportSave(state).replace('"trapPhase":"selection",', '');
  const restoredSelection = restoreSave(createGameState(), legacySelection);
  expect(restoredSelection.activeRaid?.raid.trapPhase).toBe('selection');
  const trapId = state.dungeon.rooms.get('floor-1')?.occupants.find(item => item.kind === 'trap')?.id;
  expect(trapId).toBeTruthy();
  applyGlobalAction(state, 'trigger-trap', { trapId });
  const legacyConsumed = exportSave(state).replace('"trapPhase":"trap",', '');
  const restoredConsumed = restoreSave(createGameState(), legacyConsumed);
  expect(restoredConsumed.activeRaid?.raid.trapPhase).toBe('result');
  expect(restoredConsumed.activeRaid?.raid.selectedTrapId).toBe(trapId);
  expect(restoredConsumed.activeRaid?.world.events.filter(event => event.type === 'TRAP_TRIGGERED')).toHaveLength(1);
  applyGlobalAction(restoredConsumed, 'end-battle-turn');
  expect(restoredConsumed.activeRaid?.world.events.filter(event => event.type === 'TRAP_TRIGGERED')).toHaveLength(1);
});
it('does not use another Raider event as evidence for a legacy trap save', () => {
  const state = createGameState();
  startReadyGame(state);
  resolveEndDay(state);
  applyGlobalAction(state, 'advance-raid');
  state.activeRaid!.world.dispatch({
    type: 'EMIT_EVENT',
    eventType: 'TRAP_TRIGGERED',
    payload: { roomId: 'floor-1', trapId: 'snare', raiderId: 'raider-2' },
  });
  const restored = restoreSave(createGameState(), exportSave(state).replace('"trapPhase":"selection",', ''));
  expect(restored.activeRaid?.raid.trapPhase).toBe('selection');

  state.activeRaid!.world.dispatch({
    type: 'EMIT_EVENT',
    eventType: 'TRAP_TRIGGERED',
    payload: { roomId: 'floor-1', trapId: 'snare' },
  });
  const legacyFallback = restoreSave(createGameState(), exportSave(state).replace('"trapPhase":"selection",', ''));
  expect(legacyFallback.activeRaid?.raid.trapPhase).toBe('result');
});

it('cancelling tutorial defenses refunds direct purchases and returns reserve units', () => {
  const state = createGameState(true);
  applyGlobalAction(state, 'begin-onboarding');
  while (state.narrativeStepId !== 'Q01') applyGlobalAction(state, 'narrative-continue', { stepId: state.narrativeStepId, revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q01', revision: state.dungeon.version, choice: 'identity' });
  applyGlobalAction(state, 'narrative-continue', { stepId: state.narrativeStepId, revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q01', revision: state.dungeon.version, choice: 'proceed' });
  applyGlobalAction(state, 'narrative-continue', { stepId: 'A10', revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q02', revision: state.dungeon.version, choice: 'learn' });
  const room = state.dungeon.rooms.get('floor-1')!;
  const initialGold = state.dungeon.gold;
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'dart' });
  expect(state.dungeon.gold).toBe(initialGold - TRAP_COSTS.dart!);
  applyRoomAction(state, 'floor-1', 'remove-occupant');
  expect(state.dungeon.gold).toBe(initialGold);
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:dart')).toBeUndefined();
  state.domainInventory.stacks.push({ definitionId: 'trap:dart', quantity: 1 });
  const reserveGold = state.dungeon.gold;
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'dart' });
  applyRoomAction(state, 'floor-1', 'remove-occupant');
  expect(state.dungeon.gold).toBe(reserveGold);
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:dart')?.quantity).toBe(1);
  expect(room.occupants).toHaveLength(0);
});
it('buys a historical trap into Helliyard stock and installs the owned unit', () => {
  const state = createGameState();
  startReadyGame(state);
  state.narrativeStepId = null;
  state.city.minuteOfDay = 12 * 60;
  state.surface.position = 'city';
  state.surface.service = 'treasure-shop';
  const before = state.dungeon.gold;
  const version = state.dungeon.version;
  applyGlobalAction(state, 'purchase-trap', { trapId: 'dart', version, commandId: 'buy-dart-once' });
  applyGlobalAction(state, 'purchase-trap', { trapId: 'dart', version, commandId: 'buy-dart-once' });
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:dart')?.quantity).toBe(1);
  expect(state.dungeon.gold).toBeLessThan(before);
  state.surface.position = 'helliyard';
  state.surface.service = null;
  applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'dart' });
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:dart')).toBeUndefined();
  const room = state.dungeon.rooms.get('floor-3')!;
  room.tier = 2;
  applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'snare' });
  expect(room.occupants.filter(item => item.kind === 'trap')).toHaveLength(2);
  const installed = room.occupants.find(item => item.kind === 'trap' && item.trapId === 'dart');
  expect(installed?.kind === 'trap' && installed.trapId).toBe('dart');
  applyRoomAction(state, 'floor-3', 'remove-trap', { occupantId: installed?.id });
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:dart')?.quantity).toBe(1);
  const old = room.occupants.find(item => item.kind === 'trap');
  applyRoomAction(state, 'floor-3', 'replace-trap', { occupantId: 'dart', replaceId: old?.id });
  expect(room.occupants.filter(item => item.kind === 'trap').map(item => item.trapId)).toEqual(['dart']);
  expect(state.domainInventory.stacks.find(item => item.definitionId === 'trap:snare')?.quantity).toBe(1);
});

function requireValue<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('Expected value was not found.');
  }
  return value;
}

function beginV04(state: ReturnType<typeof createGameState>) {
  applyGlobalAction(state, 'begin-onboarding');
  while (state.narrativeStepId !== 'Q01') applyGlobalAction(state, 'narrative-continue', { stepId: state.narrativeStepId, revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q01', revision: state.dungeon.version, choice: 'proceed' });
  applyGlobalAction(state, 'narrative-continue', { stepId: 'A10', revision: state.dungeon.version });
}

describe('game state and room actions', () => {
  it('keeps deferred survivors out of the starting campaign', () => {
    const state = createGameState(true);
    expect(listSlaveDtos(state)).toEqual([]);
    expect(['kael', 'vaelen', 'miri', 'sylas'].every(id => !state.dungeon.characters.has('npc-' + id))).toBe(true);
    beginV04(state);
    applyGlobalAction(state, 'narrative-choice', { stepId: 'Q02', revision: state.dungeon.version, choice: 'skip' });
    const dto = dungeonDto(state);
    expect(dto).not.toHaveProperty('initialResidents');
    expect(dto.npcs.npcs.map(npc => npc.name).join(' ')).not.toMatch(/Kael|Vaelen|Miri|Sylas/i);
    expect(dto.world.journal.find(quest => quest.id === 'prologue')?.objectives.map(objective => objective.text).join(' ')).not.toMatch(/Kael|Vaelen|Miri|Sylas/i);
    expect(dto.onboardingStage).toBe('reconstruction');
  });

  it('starts a new campaign at the main menu, then walks the awakening', () => {
    const state = createGameState(true);
    expect(dungeonDto(state).onboardingStage).toBe('main-menu');
    expect(dungeonDto(state).actions).toContainEqual(expect.objectContaining({ id: 'begin-onboarding' }));
    beginV04(state);
    expect(dungeonDto(state).onboardingStage).toBe('awakening');
    expect(dungeonDto(state).narrative?.stepId).toBe('Q02');
    expect(state.player.originId).toBeNull();
    expect(state.setupComplete).toBe(false);
    expect(() => applyGlobalAction(state, 'commit-character', { name: 'Aster' })).toThrow();
  });

  it('reaches the dawn of the Marches after the first raid and opens day one through the destiny choice', () => {
    const state = createGameState();
    startReadyGame(state);
    expect(dungeonDto(state).onboardingStage).toBe('dawn');
    expect(() => applyGlobalAction(state, 'set-difficulty', { difficulty: 'brutal' })).toThrow(
      'La difficulté est déjà choisie pour cette partie.',
    );

    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishActiveRaid(state);
    applyGlobalAction(state, 'return-to-dungeon');
    expect(dungeonDto(state).onboardingStage).toBe('destiny');
    expect(dungeonDto(state).lastRaidReport).not.toBeNull();
    expect(dungeonDto(state).actions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'set-difficulty', enabled: true }),
      ]),
    );

    applyGlobalAction(state, 'set-difficulty', { difficulty: 'brutal' });
    expect(state.difficulty).toBe('brutal');
    expect(dungeonDto(state).onboardingStage).toBe('day-one');
    expect(dungeonDto(state).actions).toContainEqual(
      expect.objectContaining({ id: 'skip-tutorial', label: 'Passer le tutoriel' }),
    );

    applyGlobalAction(state, 'skip-tutorial');
    expect(dungeonDto(state).actions).not.toContainEqual(
      expect.objectContaining({ id: 'skip-tutorial' }),
    );
    expect(dungeonDto(state).onboardingStage).toBe('day-one');
  });

  it('requires paid trap and monster defenses in separate rooms', () => {
    const state = createGameState(true);
    expect(dungeonDto(state)).toMatchObject({ name: 'Helliyard', gold: '2450', level: 1, le: 1, energy: 1, mana: 3, day: 1, view: 'starter-setup' });
    expect(listSlaveRoomDtos(state)).toHaveLength(10);
    expect(() => applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' })).toThrow();
    beginV04(state);
    applyGlobalAction(state, 'narrative-choice', { stepId: 'Q02', revision: state.dungeon.version, choice: 'learn' });
    expect(listDungeonRoomDtos(state)[0]?.actions).toContainEqual(expect.objectContaining({ id: 'arm-trap', enabled: true }));
    applyRoomAction(state, 'floor-1', 'arm-trap');
    expect(() => applyRoomAction(state, 'floor-1', 'place-monster', { occupantId: 'goblin-guard' })).toThrow();
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    expect(dungeonDto(state).gold).toBe('2100');
    expect(() => applyGlobalAction(state, 'start-game')).toThrow();
    expect(() => applyGlobalAction(state, 'end-day')).toThrow();
  });

  it('builds rooms through the server action and keeps starter defenses on separate floors', () => {
    const state = createGameState();
    applyRoomAction(state, 'cell-2', 'build-room');

    expect(listSlaveRoomDtos(state)[1]?.built).toBe(true);
    expect(dungeonDto(state).gold).toBe('800');

    applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
    expect(() => applyRoomAction(state, 'floor-1', 'place-monster', { occupantId: 'goblin-guard' })).toThrow();
    expect(listDungeonRoomDtos(state)[0]?.occupant?.kind).toBe('trap');
  });

  it('allows a trap and a monster to share a dungeon room after setup', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'snare' });
    applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'goblin-guard' });

    expect(listDungeonRoomDtos(state).find((room) => room.id === 'floor-3')?.occupants.map(
      (occupant) => occupant.kind,
    )).toEqual(['trap', 'monster']);
  });

  it('starts the room monster battle after the trap result when the Raider survives', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-2', 'remove-occupant');
    applyRoomAction(state, 'floor-1', 'place-monster', { occupantId: 'goblin-guard' });
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');

    expect(state.activeRaid?.raid.trapEncounter).toBe('floor-1');
    const trap = state.dungeon.rooms.get('floor-1')?.occupants.find((item) => item.kind === 'trap');
    if (trap?.kind !== 'trap') throw new Error('Trap not found in shared room.');
    applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
    if (state.activeRaid?.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
    applyGlobalAction(state, 'end-battle-turn');
    expect(state.activeRaid?.raid.trapPhase).toBe('result');
    expect(state.activeRaid!.raid.raider.hp).toBeGreaterThan(0);

    applyGlobalAction(state, 'end-battle-turn');

    expect(state.activeRaid?.raid.trapEncounter).toBeNull();
    expect(state.activeRaid?.raid.battle?.roomId).toBe('floor-1');
    expect(state.activeRaid?.raid.battle?.actors.some((actor) => actor.id !== 'lord' && actor.kind === 'monster')).toBe(true);
  });

  it('conserve la Correction du tour du piège jusqu’à la prochaine activation en combat', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 10;
    state.player.skillPoints = 10;
    ensureSinState(state.player).taint.wrath = 45;
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.trunk.heavy-hand' });
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.correct.correction' });
    applyGlobalAction(state, 'sin-learn', { id: 'wrath.correct.mark' });
    applyRoomAction(state, 'floor-2', 'remove-occupant');
    applyRoomAction(state, 'floor-1', 'place-monster', { occupantId: 'goblin-guard' });
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    prepareHeroTrapTurn(state);
    const raid = state.activeRaid!.raid;
    raid.raider.hp = raid.raider.maxHp = 200;
    raid.raider.resistances.damage = 20;
    raid.raider.resistances.control = 50;
    const action = dungeonDto(state).actions.find(choice => choice.payload?.act === 'correction')!;
    expect(action.enabled).toBe(true);
    const payload = { ...action.payload, commandId: 'raid-correction' };
    const coherence = state.player.soul.coherence;
    expect(applyGlobalAction(state, action.id, payload)).toMatchObject({ combatResult: { damage: 8, lustGained: 0 } });
    expect(state.player.soul.coherence).toBe(coherence - 2);
    expect(raid.raider.statuses.find(status => status.id === 'wrath-correction')?.remainingLordTurns).toBe(2);
    expect(raid.raider.statuses.some(status => status.id === 'wrath-mark')).toBe(false);
    const resumed = restoreSave(createGameState(), exportSave(state));
    const beforeReplay = exportSave(resumed);
    expect(applyGlobalAction(resumed, action.id, payload)).toMatchObject({ combatResult: { damage: 8 } });
    expect(exportSave(resumed)).toBe(beforeReplay);
    applyGlobalAction(resumed, 'end-battle-turn');
    applyGlobalAction(resumed, 'end-battle-turn');
    const battle = resumed.activeRaid!.raid.battle!;
    expect(battle.roomId).toBe('floor-1');
    expect(battle.actors.find(actor => actor.kind === 'raider')?.statuses.find(status => status.id === 'wrath-correction')?.remainingLordTurns).toBe(1);
    expect(dungeonDto(resumed).raid?.battle?.actors.find(actor => actor.kind === 'raider')?.resistances.control).toBe(42);
  });

  it('mesure le bonus de sort de rang actif puis restitue le résultat sans rejouer le coût', () => {
    for (const rank of [0, 1, 2, 3]) {
      const state = createGameState();
      startReadyGame(state);
      state.player.level = 10;
      state.player.skillPoints = 10;
      state.knownSpellIds.add('siren-call');
      state.preparedSpellIds.add('siren-call');
      ensureSinState(state.player).taint.lust = 45;
      for (let learned = 1; learned <= rank; learned += 1) {
        applyGlobalAction(state, 'sin-learn', { id: 'lust.trunk.appetite', rank: learned });
      }
      resolveEndDay(state);
      applyGlobalAction(state, 'advance-raid');
      prepareHeroTrapTurn(state);
      const raider = state.activeRaid!.raid.raider;
      raider.lust = 0;
      raider.resistances.lust = 50;
      const mana = state.player.mana;
      const expected = Math.floor(22 * (100 + [0, 10, 15, 20][rank]!) / 100 * 0.5);
      const payload = { spellId: 'siren-call', commandId: `siren-${rank}` };
      expect(applyGlobalAction(state, 'cast-spell', payload)).toMatchObject({
        combatResult: { damage: 0, lustGained: expected, resistance: 50 },
      });
      expect(state.player.mana).toBe(mana - 1);
      const snapshot = exportSave(state);
      expect(applyGlobalAction(state, 'cast-spell', payload)).toMatchObject({ combatResult: { lustGained: expected } });
      expect(exportSave(state)).toBe(snapshot);
    }
  });

  it('assigns a slave, resolves day income, and records the night raid journal', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    const courtesanDuty = listSlaveDtos(state)
      .find((slave) => slave.id === 'slave-1')!
      .actions.find((action) => action.payload?.job === 'courtesan')!;
    expect(courtesanDuty.enabled).toBe(true);
    applyGlobalAction(state, courtesanDuty.id, courtesanDuty.payload);
    expect(listSlaveDtos(state).find((slave) => slave.id === 'slave-1')?.job).toBe('courtesan');
    const result = resolveEndDay(state);

    expect(BigInt(result.economy.income)).toBeGreaterThan(0n);
    expect(result.raidId).toBe('day-1-raid');
    expect(dungeonDto(state)).toMatchObject({ view: 'raid', day: 1 });
    expect(state.raidEvents.get(result.raidId)).toHaveLength(2);
    applyGlobalAction(state, 'advance-raid');
    expect(state.raidEvents.get(result.raidId)?.some((event) => event.type === 'ROOM_ENTERED')).toBe(true);
    finishActiveRaid(state);
    expect(dungeonDto(state).day).toBe(2);
  });

  it('applies the selected difficulty and a repeatable day event to raid generation', () => {
    const normal = createGameState();
    const first = createGameState();
    const second = createGameState();
    for (const [state, difficulty] of [
      [normal, 'normal'],
      [first, 'brutal'],
      [second, 'brutal'],
    ] as const) {
      applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
      applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
      applyGlobalAction(state, 'set-difficulty', { difficulty });
      applyGlobalAction(state, 'start-game', {signatureId:'blood.vital-trace'});
      resolveEndDay(state);
    }

    expect(first.activeRaid?.raiderCount).toBe(2);
    expect(dungeonDto(first).difficulty).toBe('brutal');
    expect(dungeonDto(first).event).toEqual(dungeonDto(second).event);
    expect(first.activeRaid?.raid.raider.hp).toBe(second.activeRaid?.raid.raider.hp);
    expect(dungeonDto(first).event?.id).not.toBe('none');
    expect(first.activeRaid!.raid.raider.hp).toBeGreaterThan(normal.activeRaid!.raid.raider.hp);
    expect(dungeonDto(first).raid?.currentRaider.traits.length).toBeGreaterThan(0);
    expect(dungeonDto(first).raid?.currentRaider.resistances).toHaveProperty('damage');
    expect(() => applyGlobalAction(first, 'set-difficulty', { difficulty: 'casual' })).toThrow();
  });

  it('lets the player cast spells during the raid and triggers defenses in room order', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'dart-wall' });

    const result = resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');
    while (state.activeRaid!.raid.battle !== null) {
      finishTrapOrBattleTurn(state);
    }
    applyGlobalAction(state, 'advance-raid');
    const raiderName = state.activeRaid!.raid.raider.name;
    const damageResistance = state.activeRaid!.raid.raider.resistances.damage;
    prepareHeroTrapTurn(state);
    const beforeSpell = state.activeRaid!.raid.raider.hp;
    expect(applyGlobalAction(state, 'cast-spell', { spellId: 'ember-bolt' })).toMatchObject({
      actionScene: { image: '/images/spells/ember-bolt.webp', label: 'Ember Bolt', animation: 'spell' },
    });
    expect(state.activeRaid!.raid.raider.hp).toBe(
      beforeSpell - Math.floor(14 * (100 - damageResistance) / 100),
    );
    expect(dungeonDto(state).mana).toBe(2);
    finishActiveRaid(state);

    const events = state.raidEvents.get(result.raidId) ?? [];
    const entered = events.findIndex((event) => eventIsForRoom(event, 'ROOM_ENTERED', 'floor-3'));
    const triggered = events.findIndex((event) => eventIsForRoom(event, 'TRAP_TRIGGERED', 'floor-3'));

    expect(entered).toBeGreaterThanOrEqual(0);
    expect(triggered).toBeGreaterThan(entered);
    expect(events[triggered]?.payload).toMatchObject({
      trapId: 'dart-wall',
      effect: 'damage',
      // La partie démarre sur la signature blood.vital-trace : le malus
      // Sanguinaire (−15 % aux dégâts des pièges) s'applique.
      magnitude: Math.floor(12 * 0.85 * (100 - damageResistance) / 100),
    });
    expect(events.some((event) => event.type === 'SPELL_CAST')).toBe(true);
    expect(events.find((event) => event.type === 'SPELL_CAST')?.payload).toMatchObject({
      raiderName,
    });
    expect(listDungeonRoomDtos(state)[2]?.occupant).toMatchObject({ kind: 'trap' });
    applyGlobalAction(state, 'return-to-dungeon');
    expect(dungeonDto(state).view).toBe('main-menu');
  });

  it('returns stolen raider mana to the player without exceeding the mana cap', () => {
    const state = createGameState();
    startSpankRaid(state);
    state.player.mana = 10;
    state.activeRaid!.raid.raider.resistances.lust = 0;

    state.activeRaid!.raiderProfileId = 'knight';
    state.activeRaid!.raiderVariantId = '0';
    state.activeRaid!.raid.raider.image = '/images/classes/knight/0/calm/0_00001_.webp';
    prepareHeroTrapTurn(state);
    expect(applyGlobalAction(state, 'cast-spell', { spellId: 'spank' })).toMatchObject({
      actionScene: { image: '/images/classes/knight/0/acts/spank/scene_00001_.webp' },
      spellResult: { manaStolen: 1, lustGained: 18 },
    });

    expect(state.activeRaid!.raid.raider.mana).toBe(2);
    expect(dungeonDto(state).mana).toBe(10);
    expect(dungeonDto(state).raid?.raiderMana).toBe(2);
  });

  it('Spank reste disponible sans mana adverse, double sa magnitude et ne vole aucun PM', () => {
    const state = createGameState();
    startSpankRaid(state);
    state.activeRaid!.raid.raider.mana = 0;
    state.activeRaid!.raid.raider.resistances.lust = 0;
    prepareHeroTrapTurn(state);
    state.activeRaid!.raid.raider.lust = 0;

    const action = dungeonDto(state).actions.find(
      (candidate) => candidate.payload?.spellId === 'spank',
    );
    expect(action).toMatchObject({
      enabled: true,
      payload: { magnitude: 36 },
    });
    const mana = state.player.mana;
    expect(applyGlobalAction(state, 'cast-spell', { spellId: 'spank' })).toMatchObject({
      spellResult: { manaStolen: 0, lustGained: 36 },
    });
    expect(state.player.mana).toBe(mana - 1);
  });

  it('navigates between the main menu, town and an available location', () => {
    const state = createGameState();
    startReadyGame(state);

    expect(dungeonDto(state).actions.map((action) => action.label)).toEqual([
      'Research · Level 1 (1500 Gold)',
      'Dungeon Manager',
      'Slave Rooms',
      'Buildings & Workshop',
      'Amenities',
      'End Day',
    ]);
    expect(dungeonDto(state).navigation.map((action) => action.id)).toEqual(['main-menu', 'open-world-map', 'open-hero', 'open-inventory', 'open-journal']);
    visitTown(state);
    expect(dungeonDto(state).view).toBe('town');

    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    expect(market?.action.enabled).toBe(true);
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);
    expect(townLocationDto(state)).toMatchObject({
      id: 'slave-market',
      title: 'Slave Market',
      available: true,
    });

    applyGlobalAction(state, 'back-to-town');
    expect(dungeonDto(state).view).toBe('town');
  });

  it('uses the current class and LUST stage for portraits and keeps the kissed raider’s scene after advancing', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    const active = requireValue(state.activeRaid ?? undefined);
    active.raiderProfileId = 'sorcerer';
    for (const [ratio, stage] of [[0, 'calm'], [0.5, 'horny'], [0.75, 'edging'], [1, 'broken']] as const) {
      active.raid.raider.lust = ratio * active.raid.raider.maxLust;
      expect(dungeonDto(state).raid?.currentRaider).toMatchObject({
        lustStage: stage, image: '/images/classes/sorceress/0/' + stage + '/0_00001_.webp',
      });
    }
    active.raid.raider.lust = 0;
    active.raid.raider.hp = 0;
    applyGlobalAction(state, 'advance-raid');
    expect(applyGlobalAction(state, 'resolve-capture', { choice: 'kiss' })).toMatchObject({
      actionScene: { image: '/images/classes/sorceress/0/acts/kiss/scene_00001_.webp' },
    });
  });

  it('records defeated raiders in the diary and opens it through navigation', () => {
    const state = createGameState();
    startReadyGame(state);
    const { raidId } = resolveEndDay(state);
    const raiderName = state.activeRaid!.raid.raider.name;
    state.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });

    expect(getRaidReport(state, raidId)).toMatchObject({
      id: raidId,
      defeated: 1,
      captured: 1,
      defeatedRaiders: [{
        name: raiderName,
        image: '/images/misc/defeat.webp',
        captured: true,
        capturedRoomId: 'cell-1',
      }],
    });
    expect(listRaidReports(state)).toHaveLength(1);
    expect(dungeonDto(state)).toMatchObject({view: 'raid-result', actions: [{id: 'return-to-dungeon'}]});

    applyGlobalAction(state, 'return-to-dungeon');
    applyGlobalAction(state, 'open-raid-diary');
    expect(dungeonDto(state).view).toBe('raid-diary');
  });

  it('purchases an available market slave through the server-authoritative offer', () => {
    const state = createGameState();
    startReadyGame(state);
    visitTown(state);
    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);

    const offer = townLocationDto(state).offers?.[0];
    expect(offer?.action.enabled).toBe(true);
    applyGlobalAction(state, offer!.action.id, offer!.action.payload);

    expect(dungeonDto(state).gold).toBe('600');
    expect(state.dungeon.slaves.get('market-slave-1')).toMatchObject({
      name: 'Nina',
      roomId: 'cell-1',
      characterId: 'market-market-slave-1',
    });
    expect(state.dungeon.characters.get('market-market-slave-1')).toMatchObject({
      type: 'unique',
      essential: false,
      adult: true,
      status: 'resident',
    });
    const remainingPurchase = townLocationDto(state).offers?.find((entry) => entry.id === 'market-slave-2');
    expect(remainingPurchase).toBeDefined();
    expect(remainingPurchase?.action.enabled).toBe(false);
    expect(sumLedger(state.dungeon.ledger)).toBe(state.dungeon.gold);
  });

  it('sells a non-essential slave through the slave market', () => {
    const state = createGameState();
    startReadyGame(state);
    visitTown(state);
    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);
    const slave = state.dungeon.slaves.get('slave-1')!;
    const before = state.dungeon.gold;
    const sale = townLocationDto(state).offers?.find((offer) => offer.action.id === 'sell-slave' && offer.action.payload?.slaveId === slave.id);
    expect(sale?.action.enabled).toBe(true);
    applyGlobalAction(state, sale!.action.id, sale!.action.payload);
    expect(state.dungeon.slaves.has(slave.id)).toBe(false);
    expect(state.dungeon.gold).toBeGreaterThan(before);
    expect(state.dungeon.ledger.at(-1)?.reason).toBe(`market-sale:${slave.id}`);
  });

  it('refuses to sell an essential NPC slave', () => {
    const state = createGameState();
    startReadyGame(state);
    const npcSlave = {
      ...state.dungeon.slaves.get('slave-1')!,
      id: 'essential-slave',
      originNpcId: 'tsunade',
      characterId: 'npc-tsunade',
    };
    state.dungeon.slaves.set(npcSlave.id, npcSlave);
    visitTown(state);
    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);
    const sale = townLocationDto(state).offers?.find((offer) => offer.action.payload?.slaveId === npcSlave.id);
    expect(sale?.action.enabled).toBe(false);
    expect(() => applyGlobalAction(state, 'sell-slave', { slaveId: npcSlave.id })).toThrow(/essential/);
    expect(state.dungeon.slaves.has(npcSlave.id)).toBe(true);
  });

  it('buys and prepares spells before the raid', () => {
    const state = createGameState();
    startReadyGame(state);
    visitTown(state);
    const lockedEmporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, lockedEmporium.action.id, lockedEmporium.action.payload);
    const lockedOffer = requireValue(townLocationDto(state).offers?.find(
      (offer) => offer.id === 'siren-call',
    ));
    expect(lockedOffer.action.enabled).toBe(false);
    expect(lockedOffer.action.disabledReason).toBe('Requires level 2.');
    state.player.level = 2;
    visitTown(state);
    const arcaneEmporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, arcaneEmporium.action.id, arcaneEmporium.action.payload);
    const spellOffer = requireValue(townLocationDto(state).offers?.find(
      (offer) => offer.id === 'siren-call',
    ));
    expect(spellOffer).toMatchObject({
      image: '/images/icons/lust_icon.webp',
      action: { enabled: true },
    });
    expect(townLocationDto(state).offers?.find((offer) => offer.id === 'jolt'))
      .toMatchObject({ image: '/images/spells/jolt.webp' });
    applyGlobalAction(state, spellOffer.action.id, spellOffer.action.payload);
    expect(state.knownSpellIds.has('siren-call')).toBe(true);

    travelTo(state, 'helliyard');
    applyGlobalAction(state, 'open-amenities');
    const quarters = requireValue(amenitiesDto(state).find(
      (amenity) => amenity.id === 'player-quarters',
    ));
    applyGlobalAction(state, quarters.action.id, quarters.action.payload);
    const spell = requireValue(amenityDetailDto(state).spellbook?.find(
      (entry) => entry.id === 'siren-call',
    ));
    expect(spell).toMatchObject({
      image: '/images/icons/lust_icon.webp',
      action: { enabled: false, disabledReason: expect.stringContaining('Sanctuaire') },
    });
    expect(amenityDetailDto(state).spellbook?.find((entry) => entry.id === 'hypnosis'))
      .toMatchObject({ image: '/images/spells/hypnosis.webp', known: false });
    expect(() => applyGlobalAction(state, spell.action.id, spell.action.payload)).toThrow(/Sanctuaire/);
    applyGlobalAction(state, 'open-sanctuary');
    applyGlobalAction(state, spell.action.id, spell.action.payload);
    expect(state.preparedSpellIds.has('siren-call')).toBe(true);
    applyGlobalAction(state, 'main-menu');
    resolveEndDay(state);
    expect(state.activeRaid?.raid.spells.map((prepared) => prepared.id)).toContain('siren-call');
  });

  it('purchases a Mana Phial from the Treasure Shop', () => {
    const state = createGameState();
    startReadyGame(state);
    visitTown(state);
    const treasureShop = requireValue(townDto(state).locations.find(
      (location) => location.id === 'treasure-shop',
    ));
    applyGlobalAction(state, treasureShop.action.id, treasureShop.action.payload);
    const manaPhial = requireValue(townLocationDto(state).offers?.find(
      (offer) => offer.id === 'mana-phial',
    ));

    expect(manaPhial.action.enabled).toBe(true);
    applyGlobalAction(state, manaPhial.action.id, manaPhial.action.payload);
    expect(dungeonDto(state)).toMatchObject({ mana: 5, gold: '880' });
  });

  it('keeps classic spell offers listed once the black market opens', () => {
    const state = createGameState();
    startReadyGame(state);
    visitTown(state);
    const emporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, emporium.action.id, emporium.action.payload);
    expect(townLocationDto(state).offers?.find((offer) => offer.id === 'jolt')).toBeDefined();
    expect(townLocationDto(state).offers?.find((offer) => offer.id === 'hypnosis')).toBeUndefined();

    state.storyFlags.NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS = true;
    const offers = townLocationDto(state).offers ?? [];
    expect(offers.find((offer) => offer.id === 'jolt')).toBeDefined();
    expect(offers.find((offer) => offer.id === 'hypnosis')).toBeDefined();
  });

  it('refuses to equip a feature-flagged talent even from an old save', () => {
    const state = createGameState();
    startReadyGame(state);
    const flagged = 'general.management.supply-planning';
    state.player.skills[flagged] = 1;
    state.player.equippedSkillIds.push(flagged);
    expect(() => applyGlobalAction(state, 'equip-skill', { skillId: flagged })).toThrow(/Système requis indisponible/);

    const restored = restoreSave(state, exportSave(state));
    expect(restored.player.equippedSkillIds).toContain(flagged);
    expect(() => applyGlobalAction(restored, 'equip-skill', { skillId: flagged })).toThrow(/Système requis indisponible/);
    expect(requireValue(dungeonDto(restored).hero).skills.find((skill) => skill.id === flagged)?.status)
      .toBe('feature-unavailable');
  });

  it('blocks market purchases when no slave room is available', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    visitTown(state);
    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);

    const offer = townLocationDto(state).offers?.[0];
    expect(offer?.action).toMatchObject({
      enabled: false,
      disabledReason: 'Build or empty a slave room first.',
    });
    expect(() => applyGlobalAction(state, offer!.action.id, offer!.action.payload)).toThrow(
      'Build or empty a slave room before purchasing a slave.',
    );
  });

  it('builds and opens an amenity through server-provided actions', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'open-amenities');

    const trainingHall = amenitiesDto(state).find((amenity) => amenity.id === 'training-hall');
    expect(trainingHall?.action).toMatchObject({ id: 'build-amenity', enabled: true });
    applyGlobalAction(state, trainingHall!.action.id, trainingHall!.action.payload);
    expect(dungeonDto(state).gold).toBe('500');
    expect(amenitiesDto(state).find((amenity) => amenity.id === 'training-hall')?.built).toBe(true);

    const builtHall = amenitiesDto(state).find((amenity) => amenity.id === 'training-hall');
    applyGlobalAction(state, builtHall!.action.id, builtHall!.action.payload);
    expect(dungeonDto(state).view).toBe('amenity-room');
    expect(amenityDetailDto(state)).toMatchObject({ id: 'training-hall', title: 'Training Hall' });

    applyGlobalAction(state, 'back-to-amenities');
    expect(dungeonDto(state).view).toBe('amenities');
  });
});

it('applies equipped spell gear without a historical class bonus in combat', () => {
  const state = createGameState();
  startReadyGame(state);
  applyGlobalAction(state, 'equip-equipment', { equipmentId: 'nexus-focus' });
  applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'dart-wall' });
  resolveEndDay(state);
  applyGlobalAction(state, 'advance-raid');
  finishTrapOrBattleTurn(state);
  applyGlobalAction(state, 'advance-raid');
  while (state.activeRaid!.raid.battle !== null) {
    finishTrapOrBattleTurn(state);
  }
  applyGlobalAction(state, 'advance-raid');

  const damageResistance = state.activeRaid!.raid.raider.resistances.damage;
  prepareHeroTrapTurn(state);
  const beforeSpell = state.activeRaid!.raid.raider.hp;
  applyGlobalAction(state, 'cast-spell', { spellId: 'ember-bolt' });
  expect(state.activeRaid!.raid.raider.hp).toBe(
    beforeSpell - Math.floor(14 * 1.15 * (100 - damageResistance) / 100),
  );
});

describe('character management', () => {
  function enterPlayerQuarters(state: ReturnType<typeof createGameState>): void {
    applyGlobalAction(state, 'open-amenities');
    const quarters = requireValue(amenitiesDto(state).find(
      (amenity) => amenity.id === 'player-quarters',
    ));
    applyGlobalAction(state, quarters.action.id, quarters.action.payload);
  }

  it('exposes stats, portraits, skills and progression points in the hero view', () => {
    const state = createGameState();
    startReadyGame(state);
    const hero = requireValue(dungeonDto(state).hero);

    expect(hero).toMatchObject({
      name: 'Loki',
      classId: 'blood',
      level: 1,
      experience: 0,
      experienceToNextLevel: 100,
      statPoints: 10,
      skillPoints: 0,
      portrait: { id: null, url: '/images/descendant/heritage/blood.webp' },
    });
    expect(hero.stats.map((stat) => stat.id)).toEqual([
      'strength', 'magic', 'espionage', 'craft', 'diplomacy', 'command',
    ]);
    expect(hero.stats.every((stat) => stat.value === 8)).toBe(true);
    expect(hero.portraits).toHaveLength(8);
    expect(hero.portraits.map(portrait => portrait.id).sort()).toEqual(['beasts','blood','laws','mind','shadows','souls','surface','void']);
    expect(hero.portraits.find(portrait => portrait.id === 'blood')).toMatchObject({
      url: '/images/descendant/heritage/blood.webp',
      selected: false,
      action: expect.objectContaining({ id: 'set-portrait', enabled: true }),
    });
    expect(hero.portraits.every(portrait => portrait.url === '/images/descendant/heritage/' + portrait.id + '.webp')).toBe(true);
    const lockedSkill = requireValue(
      hero.skills.find((skill) => skill.id === 'general.management.iron-logistics'),
    );
    expect(lockedSkill).toMatchObject({
      unlocked: false,
      equipped: false,
      rank: 0,
      maxRank: 3,
      requiredLevel: 2,
      image: '/images/icons/maintenance_icon.webp',
      branchLabel: 'Tronc',
      tierLabel: 'Palier I',
      nextCost: 1,
    });
    expect(lockedSkill.actions[0]).toMatchObject({
      id: 'unlock-skill',
      enabled: false,
      disabledReason: 'Requires level 2.',
    });
  });

  it('grants stat and skill points on level up and allocates them to stats', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'allocate-stat', { stat: 'strength' });
    expect(state.player.stats.strength).toBe(9);
    expect(state.player.statPoints).toBe(9);

    state.player.experience = 90;
    resolveEndDay(state);
    state.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    applyGlobalAction(state, 'return-to-dungeon');

    expect(dungeonDto(state).hero).toMatchObject({
      level: 2,
      statPoints: 11,
      skillPoints: 2,
    });
    const strengthAction = requireValue(
      dungeonDto(state).hero?.stats.find((stat) => stat.id === 'strength'),
    ).action;
    applyGlobalAction(state, strengthAction.id, strengthAction.payload);
    expect(state.player.stats.strength).toBe(10);
    expect(state.player.statPoints).toBe(10);
    expect(() => applyGlobalAction(state, 'allocate-stat', { stat: 'charisma' })).toThrow(
      'Choose a valid stat to improve.',
    );
  });

  it('unlocks, improves and equips general skills with skill points', () => {
    const state = createGameState();
    startReadyGame(state);
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.mana-wellspring' }),
    ).toThrow('Requires level 3.');
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.iron-logistics' }),
    ).toThrow('Requires level 2.');
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.cover' }),
    ).toThrow('Requires a trunk talent of this tree.');

    state.player.level = 5;
    state.player.skillPoints = 5;
    applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.mana-wellspring' });
    expect(state.player.skills['general.combat.mana-wellspring']).toBe(1);
    applyGlobalAction(state, 'upgrade-skill', { skillId: 'general.combat.mana-wellspring' });
    expect(state.player.skills['general.combat.mana-wellspring']).toBe(2);
    expect(state.player.skillPoints).toBe(3);
    expect(() =>
      applyGlobalAction(state, 'upgrade-skill', { skillId: 'general.combat.mana-wellspring' }),
    ).toThrow('This skill already reached its maximum rank.');

    applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.weapon-mastery' });
    applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.deep-focus' });
    applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.iron-logistics' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'general.combat.mana-wellspring' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'general.combat.weapon-mastery' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'general.combat.deep-focus' });
    expect(state.player.equippedSkillIds).toHaveLength(3);
    expect(() =>
      applyGlobalAction(state, 'equip-skill', { skillId: 'general.management.iron-logistics' }),
    ).toThrow('Equip no more than 3 skills.');

    applyGlobalAction(state, 'unequip-skill', { skillId: 'general.combat.weapon-mastery' });
    expect(state.player.equippedSkillIds).toEqual([
      'general.combat.mana-wellspring',
      'general.combat.deep-focus',
    ]);
    applyGlobalAction(state, 'equip-skill', { skillId: 'general.combat.weapon-mastery' });
    expect(() => applyGlobalAction(state, 'equip-skill', { skillId: 'stern-command' })).toThrow(
      'Only unlocked skills can be equipped.',
    );
  });

  it('applies equipped skill effects and stat bonuses after the night raid', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 3;
    state.player.skillPoints = 3;
    applyGlobalAction(state, 'unlock-skill', { skillId: 'general.combat.deep-focus' });
    applyGlobalAction(state, 'upgrade-skill', { skillId: 'general.combat.deep-focus' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'general.combat.deep-focus' });

    resolveEndDay(state);
    finishActiveRaid(state);
    expect(state.player.energy).toBe(4);

    const captureState = createGameState();
    startReadyGame(captureState);
    captureState.player.level = 2;
    captureState.player.stats.espionage = 10;
    captureState.player.skillPoints = 4;
    applyGlobalAction(captureState, 'unlock-skill', {
      skillId: 'general.exploration.hunters-instinct',
    });
    applyGlobalAction(captureState, 'upgrade-skill', {
      skillId: 'general.exploration.hunters-instinct',
    });
    applyGlobalAction(captureState, 'upgrade-skill', {
      skillId: 'general.exploration.hunters-instinct',
    });
    applyGlobalAction(captureState, 'equip-skill', {
      skillId: 'general.exploration.hunters-instinct',
    });
    resolveEndDay(captureState);
    captureState.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(captureState, 'advance-raid');
    applyGlobalAction(captureState, 'resolve-capture', { choice: 'enslave' });
    expect(captureState.activeRaid!.defeatedRaiders[0]?.experienceReward).toBe(40);
  });

  it('sets and validates the hero portrait', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'set-portrait', { portraitId: 'blood' });
    expect(state.player.portraitId).toBe('blood');
    expect(dungeonDto(state).hero?.portrait).toEqual({
      id: 'blood',
      url: '/images/descendant/heritage/blood.webp',
    });
    expect(() => applyGlobalAction(state, 'set-portrait', { portraitId: 'unknown' })).toThrow(
      'Choose a valid portrait.',
    );
  });

  it('clears portrait ids from the retired raider-class portrait list when loading a save', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.portraitId = 'knight';

    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player.portraitId).toBeNull();
    expect(restored.player.retiredPortraitId).toBe('knight');
    expect(dungeonDto(restored).hero?.portraits.map(portrait => portrait.id).sort()).toEqual(['beasts','blood','laws','mind','shadows','souls','surface','void']);
  });

  it('preserves equipment across hero edits and rejects legacy class switching', () => {
    const state = createGameState();
    startReadyGame(state);
    const hero = requireValue(dungeonDto(state).hero);
    expect(hero.equipment.find((item) => item.id === 'oathblade')).toMatchObject({
      image: '/images/equipment/oathblade_00001_.webp',
      action: expect.objectContaining({ id: 'equip-equipment', enabled: true }),
    });

    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'oathblade' });
    expect(state.player.equippedEquipmentId).toBe('oathblade');
    applyGlobalAction(state, 'equip-equipment', { equipmentId: 'nexus-focus' });
    expect(() => applyGlobalAction(state, 'set-hero', { name: 'Loki', classId: 'arcanist' })).toThrow(/Premier Éveil/);
    applyGlobalAction(state, 'set-hero', { name: 'Renamed' });
    expect(state.player.equippedEquipmentId).toBe('nexus-focus');
  });

  it('accepts safe custom portraits and preserves them in saved games', () => {
    const state = createGameState();
    startReadyGame(state);
    const portraitUrl = '/uploads/portraits/00000000-0000-4000-8000-000000000001.webp';
    applyGlobalAction(state, 'set-hero', {
      name: 'Loki',
      portraitUrl,
    });

    expect(dungeonDto(state).hero?.portrait).toEqual({ id: null, url: portraitUrl });
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(dungeonDto(restored).hero?.portrait).toEqual({ id: null, url: portraitUrl });
    expect(() => applyGlobalAction(state, 'set-hero', {
      name: 'Changed',
      portraitUrl: 'https://example.invalid/portrait.webp',
    })).toThrow('Choose a normalized custom portrait.');
    expect(state.player.name).toBe('Loki');
    expect(state.player.soul.origin).toBe('blood.vital-trace');
  });

  it('restores legacy custom portrait Data URLs from existing saves', () => {
    const state = createGameState();
    startReadyGame(state);
    const save = JSON.parse(exportSave(state)) as {
      player: Record<string, unknown>;
    };
    delete save.player.customPortraitUrl;
    save.player.customPortraitDataUrl = 'data:image/png;base64,AAAA';

    const restored = restoreSave(createGameState(), JSON.stringify(save));
    expect(dungeonDto(restored).hero?.portrait).toEqual({
      id: null,
      url: 'data:image/png;base64,AAAA',
    });
  });

  it('improves learned spells with gold up to their maximum rank', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 2;
    visitTown(state);
    const emporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, emporium.action.id, emporium.action.payload);
    const offer = requireValue(townLocationDto(state).offers?.find(
      (item) => item.id === 'siren-call',
    ));
    applyGlobalAction(state, offer.action.id, offer.action.payload);

    travelTo(state, 'helliyard');
    enterPlayerQuarters(state);
    const entry = requireValue(
      amenityDetailDto(state).spellbook?.find((spell) => spell.id === 'siren-call'),
    );
    expect(entry).toMatchObject({ known: true, rank: 1, maxRank: 3, requiredLevel: 2 });
    expect(entry.upgradeAction).toMatchObject({ id: 'upgrade-spell', enabled: true });
    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'upgrade-spell', { spellId: 'siren-call' });
    expect(state.player.spellRanks['siren-call']).toBe(2);
    expect(state.dungeon.gold).toBe(goldBefore - 250n);

    state.player.spellRanks['siren-call'] = 3;
    const maxed = requireValue(
      amenityDetailDto(state).spellbook?.find((spell) => spell.id === 'siren-call'),
    );
    expect(maxed.upgradeAction.enabled).toBe(false);
    expect(() => applyGlobalAction(state, 'upgrade-spell', { spellId: 'siren-call' })).toThrow(
      'This spell already reached its maximum rank.',
    );
    expect(() => applyGlobalAction(state, 'upgrade-spell', { spellId: 'frailty' })).toThrow(
      'Only learned spells can be improved.',
    );
  });

  it('keeps the prepared spell limit at four spells', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 4;
    state.preparedSpellIds = new Set(['ember-bolt', 'mending-light']);
    state.knownSpellIds = new Set([
      'ember-bolt',
      'mending-light',
      'siren-call',
      'binding-word',
      'war-chant',
      'frailty',
    ]);
    applyGlobalAction(state, 'skip-tutorial');
    applyGlobalAction(state, 'open-sanctuary');

    for (const spellId of ['siren-call', 'binding-word']) {
      const current = dungeonDto(state).hero.progression!.entries.find(entry => entry.id === spellId)!;
      const prepare = requireValue(current.actions.find(action => action.id === 'toggle-prepared-spell'));
      expect(prepare.enabled).toBe(true);
      applyGlobalAction(state, prepare.id, prepare.payload);
    }
    expect(state.preparedSpellIds.size).toBe(4);
    const warChant = dungeonDto(state).hero.progression!.entries.find(entry => entry.id === 'war-chant')!;
    const prepare = requireValue(warChant.actions.find(action => action.id === 'toggle-prepared-spell'));
    expect(prepare).toMatchObject({ enabled: false, disabledReason: 'Grimoire complet · 4 emplacements.' });
    expect(() => applyGlobalAction(state, prepare.id, prepare.payload)).toThrow(/complet/);
    expect(state.preparedSpellIds.size).toBe(4);
  });

  it('grants storage capacity through the inventory-audit talent', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 2;
    state.player.skillPoints = 3;
    applyGlobalAction(state, 'unlock-skill', {
      skillId: 'general.management.inventory-audit',
    });
    applyGlobalAction(state, 'upgrade-skill', {
      skillId: 'general.management.inventory-audit',
    });
    applyGlobalAction(state, 'equip-skill', {
      skillId: 'general.management.inventory-audit',
    });
    expect(dungeonDto(state).materialsCap).toBe(Math.round(120 * 1.1));
  });

  it('locks unwired talents behind their feature flag once prerequisites pass', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 10;
    state.player.skillPoints = 10;
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.research-method' }),
    ).toThrow('Requires a trunk talent of this tree.');
    state.player.skills['general.management.iron-logistics'] = 1;
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.research-method' }),
    ).toThrow('Système requis indisponible : research.');
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.duty-roster' }),
    ).toThrow('Système requis indisponible : staff assignments.');
    state.player.level = 20;
    expect(() =>
      applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.estate-governor' }),
    ).toThrow('Requires a tier V talent of this tree.');
  });

  it('migrates the six historical talents and refunds the retired ones once', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 10;
    state.player.skillPoints = 4;
    state.player.skills = {
      'iron-logistics': 3,
      'dungeon-taskmaster': 2,
      'weapon-mastery': 3,
      'stern-command': 2,
      'shadow-resonance': 3,
    };
    state.player.equippedSkillIds = ['weapon-mastery', 'stern-command'];

    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player.skills).toEqual({
      'general.management.iron-logistics': 3,
      'general.management.taskmaster': 2,
      'general.combat.weapon-mastery': 3,
    });
    expect(restored.player.equippedSkillIds).toEqual(['general.combat.weapon-mastery']);
    expect(restored.player.skillPoints).toBe(9);
    expect(restoreSave(restored, exportSave(restored)).player).toEqual(restored.player);
  });

  it('keeps character progression through a save round trip', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 5;
    state.player.stats = {
      strength: 10, magic: 11, espionage: 9, craft: 8, diplomacy: 8, command: 8,
    };
    state.player.statPoints = 2;
    state.player.skillPoints = 1;
    state.player.skills = { 'general.management.iron-logistics': 2 };
    state.player.equippedSkillIds = ['general.management.iron-logistics'];
    state.player.portraitId = 'blood';
    state.player.spellRanks = { 'ember-bolt': 2 };

    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player).toMatchObject({
      level: 5,
      statPoints: 2,
      skillPoints: 1,
      skills: { 'general.management.iron-logistics': 2 },
      equippedSkillIds: ['general.management.iron-logistics'],
      portraitId: 'blood',
      spellRanks: { 'ember-bolt': 2 },
    });
    expect(restored.player.stats).toEqual({
      strength: 10, magic: 11, espionage: 9, craft: 8, diplomacy: 8, command: 8,
    });

    const legacy = JSON.parse(exportSave(state)) as Record<string, unknown>;
    const legacyPlayer = legacy.player as Record<string, unknown>;
    for (const field of [
      'stats',
      'statPoints',
      'skillPoints',
      'skills',
      'equippedSkillIds',
      'portraitId',
      'spellRanks',
    ]) {
      delete legacyPlayer[field];
    }
    const migrated = restoreSave(createGameState(), JSON.stringify(legacy));
    expect(migrated.player.stats).toEqual({
      strength: 8, magic: 8, espionage: 8, craft: 8, diplomacy: 8, command: 8,
    });
    expect(migrated.player.statPoints).toBe(0);
    expect(migrated.player.skillPoints).toBe(0);
    expect(migrated.player.skills).toEqual({});
    expect(migrated.player.equippedSkillIds).toEqual([]);
    expect(migrated.player.portraitId).toBeNull();
    expect(migrated.player.spellRanks).toEqual({});
  });
});

describe('raider and slave character sheets', () => {
  it('centralizes unique residents and preserves them through save migration', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira'));
    expect(mira.characterId).toBe('unique-mira');
    expect(mira.characterType).toBe('unique');
    expect(mira.status).toBe('resident');

    const restored = restoreSave(createGameState(), exportSave(state));
    const restoredMira = requireValue(listSlaveDtos(restored).find((slave) => slave.name === 'Mira'));
    expect(restoredMira.characterId).toBe('unique-mira');
    expect(restored.dungeon.characters.get('unique-mira')?.identity.name).toBe('Mira');
  });

  it('keeps the raider identity, sheet and progression when enslaving a capture', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    const capturedRaiderId = state.activeRaid!.raid.raider.id;
    const capturedName = state.activeRaid!.raid.raider.name;
    state.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });

    const slaves = listSlaveDtos(state);
    const captured = requireValue(slaves.find((slave) => slave.originRaiderId !== undefined));
    expect(captured.originRaiderId).toBe(capturedRaiderId);
    expect(captured.name).toBe(capturedName);
    expect(captured.charmed).toBe(false);
    expect(captured.archetype).toBeTruthy();
    expect(captured.portrait).toBeTruthy();
    expect(captured.level).toBeGreaterThanOrEqual(1);
    expect(captured.level).toBeLessThanOrEqual(state.player.level + 2);
    expect(captured.physicalTraits.length).toBeGreaterThanOrEqual(1);
    expect(captured.kinks.length).toBeGreaterThanOrEqual(1);
    expect(captured.turnOffs.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(captured.stats).length).toBe(6);
    expect(captured.experienceToNextLevel).toBe(captured.level * 100);
    expect(captured.scenes).toHaveLength(7);
    expect(captured.scenes.every((scene) => scene.action.id === 'hold-scene')).toBe(true);
    expect(captured.characterType).toBe('raider');
    expect(captured.status).toBe('enslaved');
    expect(captured.characterId).toBe(`raider-${capturedRaiderId}`);
    expect(state.dungeon.characters.get(captured.characterId)?.originRaiderId).toBe(capturedRaiderId);
  });

  it('marks a slave as charmed when the capture was caused by lust', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    state.activeRaid!.raid.raider.lust = state.activeRaid!.raid.raider.maxLust;
    applyGlobalAction(state, 'advance-raid');
    if (state.activeRaid!.world.blocked !== null) {
      applyGlobalAction(state, 'continue-raid');
    }
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });

    const captured = requireValue(
      listSlaveDtos(state).find((slave) => slave.originRaiderId !== undefined),
    );
    expect(captured.charmed).toBe(true);
  });

  it('exposes the raider character sheet in the raid view', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    const sheet = requireValue(dungeonDto(state).raid?.currentRaider.sheet);
    expect(sheet.archetype).toBeTruthy();
    expect(sheet.level).toBeGreaterThanOrEqual(1);
    expect(sheet.physicalTraits.length).toBeGreaterThanOrEqual(1);
    expect(sheet.skills.every((skill) => skill.trainAction === null)).toBe(true);
  });

  it('applies deterministic scene reactions from kinks and turn-offs', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira'));

    applyGlobalAction(state, 'hold-scene', { slaveId: mira.id, sceneId: 'tender-night' });
    const delighted = requireValue(
      listSlaveDtos(state).find((slave) => slave.id === mira.id),
    );
    expect(delighted.charm).toBe(mira.charm + 6);
    expect(delighted.obedience).toBe(mira.obedience + 2);
    expect(delighted.corruption).toBe(mira.corruption + 2);
    expect(delighted.fatigue).toBe(mira.fatigue + 8);
    expect(delighted.experience).toBe(mira.experience + 18);

    applyGlobalAction(state, 'hold-scene', { slaveId: mira.id, sceneId: 'degrading-display' });
    const disliked = requireValue(
      listSlaveDtos(state).find((slave) => slave.id === mira.id),
    );
    expect(disliked.charm).toBe(delighted.charm + 5);
    expect(disliked.obedience).toBe(delighted.obedience + 2);
    expect(disliked.corruption).toBe(delighted.corruption + 3);
    expect(disliked.fatigue).toBe(delighted.fatigue + 8);
  });

  it('levels a slave up and grants training points from scene experience', () => {
    const state = createGameState();
    startReadyGame(state);
    const sera = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Sera'));
    state.dungeon.slaves.get(sera.id)!.experience = 99;

    applyGlobalAction(state, 'hold-scene', {
      slaveId: sera.id,
      sceneId: 'arcane-ritual',
    });

    const leveled = requireValue(
      listSlaveDtos(state).find((slave) => slave.id === sera.id),
    );
    expect(leveled.level).toBe(2);
    expect(leveled.experience).toBe(17);
    expect(leveled.trainingPoints).toBe(1);
  });

  it('trains slave skills with training points and gold', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira'));
    const sera = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Sera'));
    const slave = state.dungeon.slaves.get(mira.id)!;
    slave.trainingPoints = 3;
    const goldBefore = state.dungeon.gold;

    expect(() =>
      applyGlobalAction(state, 'train-slave-skill', { slaveId: sera.id, skillId: 'silver-tongue' }),
    ).toThrow('requires slave level 2');

    applyGlobalAction(state, 'train-slave-skill', { slaveId: mira.id, skillId: 'silver-tongue' });
    expect(slave.skills).toMatchObject({ 'erotic-dance': 1, 'silver-tongue': 1 });
    expect(slave.trainingPoints).toBe(2);
    expect(state.dungeon.gold).toBe(goldBefore - 150n);

    applyGlobalAction(state, 'train-slave-skill', { slaveId: mira.id, skillId: 'erotic-dance' });
    expect(slave.skills).toMatchObject({ 'erotic-dance': 2 });
    expect(slave.trainingPoints).toBe(0);
    expect(state.dungeon.gold).toBe(goldBefore - 450n);
  });

  it('refuses scenes and training while a raid is running or the slave is exhausted', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira'));
    state.dungeon.slaves.get(mira.id)!.fatigue = 100;

    const exhausted = requireValue(
      listSlaveDtos(state).find((slave) => slave.id === mira.id),
    );
    expect(
      exhausted.scenes.every((scene) => scene.action.enabled === false),
    ).toBe(true);
    expect(() =>
      applyGlobalAction(state, 'hold-scene', { slaveId: mira.id, sceneId: 'tender-night' }),
    ).toThrow('too exhausted');

    resolveEndDay(state);
    if (state.activeRaid!.world.blocked !== null) {
      applyGlobalAction(state, 'continue-raid');
    }
    expect(() =>
      applyGlobalAction(state, 'hold-scene', { slaveId: mira.id, sceneId: 'tender-night' }),
    ).toThrow('Finish the active raid before using other dungeon actions.');
    expect(() =>
      applyGlobalAction(state, 'train-slave-skill', { slaveId: mira.id, skillId: 'erotic-dance' }),
    ).toThrow('Finish the active raid before using other dungeon actions.');
  });

  it('keeps slave sheets and progression through a save round trip', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira'));
    state.dungeon.slaves.get(mira.id)!.trainingPoints = 2;
    applyGlobalAction(state, 'hold-scene', { slaveId: mira.id, sceneId: 'tender-night' });

    const restored = restoreSave(createGameState(), exportSave(state));
    const restoredMira = requireValue(
      listSlaveDtos(restored).find((slave) => slave.name === 'Mira'),
    );
    expect(restoredMira).toMatchObject({
      charm: mira.charm + 6,
      obedience: mira.obedience + 2,
      level: mira.level,
      trainingPoints: 2,
      archetype: mira.archetype,
      portrait: mira.portrait,
      kinks: mira.kinks,
      turnOffs: mira.turnOffs,
    });
    expect(restoredMira.physicalTraits).toEqual(mira.physicalTraits);
    expect(restoredMira.skills.map((skill) => [skill.id, skill.rank])).toEqual(
      mira.skills.map((skill) => [skill.id, skill.rank]),
    );
  });
});

function resolveEncounter(state: ReturnType<typeof createGameState>): void {
  for (let turn = 0; turn < 96; turn += 1) {
    const active = state.activeRaid;
    if (active === undefined || active.complete) {
      return;
    }
    if (active.world.blocked !== null) {
      applyGlobalAction(state, 'continue-raid');
      continue;
    }
    if (active.pendingCapture !== null || active.raid.battle === null) {
      return;
    }
    finishTrapOrBattleTurn(state);
  }
  throw new Error('Battle did not resolve within the test turn bound.');
}

describe('turn-based invasion battles', () => {
  it('exposes the battle in the raid view, supports troop commands and turn resolution', () => {
    const state = createGameState();
    startReadyGame(state);
    const { raidId } = resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    if (state.activeRaid?.raid.trapEncounter !== null || state.activeRaid?.raid.battle !== null) finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const view = requireValue(dungeonDto(state).raid);
    expect(view.battle).not.toBeNull();
    expect(view.battle?.actors.map((actor) => actor.kind)).toEqual(['raider', 'monster']);
    expect(view.battle?.lord).toEqual({ id: 'lord', name: state.player.name });
    expect(view.battle?.actors.some((actor) => actor.id === 'lord')).toBe(false);
    expect(view.battle?.activeActorId).toBe('lord');
    expect(view.battle?.turnOrder).toContain('lord');
    const battleActionIds = requireValue(view.battle).actions.map((action) => action.id);
    expect(battleActionIds).toContain('end-battle-turn');
    expect(battleActionIds).toContain('battle-command');
    expect(dungeonDto(state).actions.find((action) => action.id === 'advance-raid')?.enabled).toBe(false);

    const monsterActor = requireValue(view.battle?.actors.find((actor) => actor.kind === 'monster'));
    const raiderActor = requireValue(view.battle?.actors.find((actor) => actor.kind === 'raider'));
    applyGlobalAction(state, 'battle-command', {
      actorId: monsterActor.id,
      targetId: raiderActor.id,
    });
    expect(
      (state.raidEvents.get(raidId) ?? []).some((event) => event.type === 'TROOP_COMMAND'),
    ).toBe(true);

    resolveEncounter(state);
    expect(dungeonDto(state).raid?.battle).toBeNull();
  });

  it('captures a raider through LUST during a battle and keeps her sheet on enslavement', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'spider' });
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');
    resolveEncounter(state);
    applyGlobalAction(state, 'advance-raid');

    const seducer = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'monster'),
    );
    seducer.combatStyle = 'lust';
    seducer.lustAttack = 40;
    state.activeRaid!.raid.raider.resistances.lust = 0;
    resolveEncounter(state);
    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    expect(state.activeRaid?.raid.captureCause).toBe('lust');

    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    const enslaved = listSlaveDtos(state).find((slave) => slave.originRaiderId !== null);
    expect(enslaved).toBeDefined();
  });

  it('opens a domination scene in the capture room when LUST breaks the raider', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'spider' });
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const monster = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'monster'),
    );
    monster.combatStyle = 'lust';
    monster.lustAttack = 40;
    state.activeRaid!.raid.raider.resistances.lust = 0;

    resolveEncounter(state);
    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    expect(state.activeRaid?.raid.captureCause).toBe('lust');

    let dto = dungeonDto(state);
    const dominationActions = dto.actions.filter((action) => action.id === 'perform-domination');
    expect(dominationActions.map((action) => action.payload?.act)).toEqual([
      'tease',
      'kiss',
      'spank',
      'undress',
      'anal',
      'vaginal',
      'oral',
      'breast',
    ]);

    const gluttonyBefore = ensureSinState(state.player).taint.gluttony;
    applyGlobalAction(state, 'perform-domination', { act: 'oral' });
    expect(ensureSinState(state.player).taint.gluttony).toBe(gluttonyBefore + SIN_TAINT_GAINS.lustAct);
    dto = dungeonDto(state);
    expect(dto.capturePending?.domination).not.toBeNull();
    expect(dto.capturePending?.domination?.tag).toBe('oral');
    expect(dto.capturePending?.domination?.acts.length).toBeGreaterThan(0);
    expect(dto.capturePending?.domination?.acts[0]?.asset).toContain('/oral/');
    expect(dto.capturePending?.image).toMatch(/\/(?:broken|calm)\//);
    expect(
      state.activeRaid?.world.events.some((event) => event.type === 'MASTER_DOMINATION'),
    ).toBe(true);
    expect(
      dto.actions.some((action) => action.id === 'perform-domination'),
    ).toBe(false);
    expect(() => applyGlobalAction(state, 'perform-domination', { act: 'oral' })).toThrow(/already been dominated/);
    expect(ensureSinState(state.player).taint.gluttony).toBe(gluttonyBefore + SIN_TAINT_GAINS.lustAct);

    expect(() => applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' })).toThrow(/current scene/);
    const scene = requireValue(dto.capturePending?.domination);
    for (let step = 0; step < scene.acts.length - 1; step++) {
      const action = requireValue(dto.actions[0]);
      expect(dto.actions).toHaveLength(1);
      expect(action.id).toBe('continue-domination');
      applyGlobalAction(state, action.id, action.payload);
      expect(() => applyGlobalAction(state, action.id, action.payload)).toThrow(/no longer active/);
      dto = dungeonDto(state);
      expect(dto.capturePending?.domination?.currentStep).toBe(step + 1);
    }
    expect(scene.acts.at(-1)?.tag).toBe('cum');
    expect(dto.actions[0]?.id).toBe('resolve-capture');
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    const report = state.activeRaid?.defeatedRaiders.at(-1);
    expect(report?.domination?.tag).toBe('oral');
  });

  it('keeps monster damage and defeat between raiders of the same invasion', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.reputation = 100;
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const firstBattle = requireValue(state.activeRaid?.raid.battle);
    const monsterActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'monster'));
    monsterActor.hp = 20;
    const raiderActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'raider'));
    raiderActor.hp = 1;
    raiderActor.initiative = 11;
    firstBattle.round = 3;
    firstBattle.turnOrder = [firstBattle.lord.id, raiderActor.id, monsterActor.id];
    firstBattle.turnIndex = 0;
    firstBattle.activeActorId = firstBattle.lord.id;
    finishTrapOrBattleTurn(state);

    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    const occupant = requireValue(
      state.dungeon.rooms
        .get('floor-2')
        ?.occupants.find((item) => item.kind === 'monster'),
    );
    expect(occupant.kind === 'monster' && occupant.hp)
      .toBe(20 - raiderActor.attack);

    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    expect(state.activeRaid?.complete).toBe(false);
    expect(state.activeRaid?.raiderIndex).toBe(1);

    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');
    const secondBattle = requireValue(state.activeRaid?.raid.battle);
    const secondMonster = requireValue(
      secondBattle.actors.find((actor) => actor.kind === 'monster'),
    );
    expect(secondMonster.hp)
      .toBe(20 - raiderActor.attack);
    expect(secondMonster.maxHp).toBe(45);

    secondMonster.hp = 0;
    finishTrapOrBattleTurn(state);
    expect(state.activeRaid?.raid.battle).toBeNull();
    expect(state.activeRaid?.raid.inCorridor).toBe(true);
    const deadOccupant = requireValue(
      state.dungeon.rooms
        .get('floor-2')
        ?.occupants.find((item) => item.kind === 'monster'),
    );
    expect(deadOccupant.kind === 'monster' && deadOccupant.hp).toBe(0);
  });

  it('loads equipped slaves into the defense team and syncs their hp between waves', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.reputation = 100;
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-1' });
    expect(listSlaveDtos(state).find((slave) => slave.id === 'slave-1')?.raidEquipped).toBe(true);
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const firstBattle = requireValue(state.activeRaid?.raid.battle);
    const ally = requireValue(firstBattle.actors.find((actor) => actor.kind === 'ally'));
    expect(ally.id).toBe('slave-1');
    expect(ally.maxHp).toBe(68);
    expect(firstBattle.actors.some((actor) => actor.id === 'slave-2')).toBe(false);

    ally.hp = 5;
    const raiderActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'raider'));
    raiderActor.hp = 1;
    finishTrapOrBattleTurn(state);
    expect(state.dungeon.slaves.get('slave-1')?.raidHp).toBe(5);
    expect(state.activeRaid?.pendingCapture).not.toBeNull();

    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const secondBattle = requireValue(state.activeRaid?.raid.battle);
    const secondAlly = requireValue(secondBattle.actors.find((actor) => actor.kind === 'ally'));
    expect(secondAlly.id).toBe('slave-1');
    expect(secondAlly.hp).toBe(5);
    expect(state.dungeon.slaves.has('slave-1')).toBe(true);
  });

  it('keeps the dungeon lord without hp and impossible to target or command', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const view = requireValue(dungeonDto(state).raid);
    const battle = requireValue(view.battle);
    expect(battle.lord).toEqual({ id: 'lord', name: state.player.name });
    expect('hp' in (battle.lord ?? {})).toBe(false);
    expect(battle.actors.some((actor) => actor.id === 'lord')).toBe(false);

    const raiderActor = requireValue(battle.actors.find((actor) => actor.kind === 'raider'));
    expect(() =>
      applyGlobalAction(state, 'battle-command', { actorId: 'lord', targetId: raiderActor.id }),
    ).toThrow('cannot be commanded');
    const monsterActor = requireValue(battle.actors.find((actor) => actor.kind === 'monster'));
    expect(() =>
      applyGlobalAction(state, 'battle-command', { actorId: monsterActor.id, targetId: 'lord' }),
    ).toThrow('never be a target');
  });

  it('keeps monster hp and defense equipment through a save round trip', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-2' });
    const monster = requireValue(
      state.dungeon.rooms
        .get('floor-2')
        ?.occupants.find((item) => item.kind === 'monster'),
    );
    if (monster.kind !== 'monster') {
      throw new Error('Expected a monster occupant.');
    }
    monster.hp = 31;

    const restored = restoreSave(createGameState(), exportSave(state));
    const restoredMonster = requireValue(
      restored.dungeon.rooms
        .get('floor-2')
        ?.occupants.find((item) => item.kind === 'monster'),
    );
    expect(restoredMonster.kind === 'monster' && restoredMonster.hp).toBe(31);
    expect(restored.dungeon.slaves.get('slave-2')?.raidEquipped).toBe(true);
  });

  it('resurrects a downed raider as a dungeon ally for the next wave', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.reputation = 100;
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');

    const downed = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'raider'),
    );
    downed.hp = 1;
    finishTrapOrBattleTurn(state);

    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    expect(
      dungeonDto(state).actions.some((action) => action.payload?.choice === 'resurrect'),
    ).toBe(true);

    applyGlobalAction(state, 'resolve-capture', { choice: 'resurrect' });
    expect(state.activeRaid?.allies).toHaveLength(1);

    applyGlobalAction(state, 'advance-raid');
    if (state.activeRaid?.raid.trapEncounter !== null) finishTrapEncounter(state);
    applyGlobalAction(state, 'advance-raid');
    const battle = state.activeRaid?.raid.battle;
    expect(battle?.actors.some((actor) => actor.kind === 'ally')).toBe(true);
    const ally = requireValue(battle?.actors.find((actor) => actor.kind === 'ally'));
    const raider = requireValue(battle?.actors.find((actor) => actor.kind === 'raider'));
    expect(ally.id.startsWith('ally-')).toBe(true);
    expect(ally.id).not.toBe(raider.id);
    expect(battle?.actors.filter((actor) => actor.id === ally.id)).toHaveLength(1);

    applyGlobalAction(state, 'battle-command', { actorId: ally.id, targetId: raider.id });
    expect(ally.commandedTargetId).toBe(raider.id);
    expect(
      battle?.actors.find((actor) => actor.kind === 'raider')?.commandedTargetId,
    ).toBeNull();
  });

  it('grants the Lust Sin taint once per lust capture, whatever the resolution choice', () => {
    for (const choice of ['kiss', 'enslave', 'resurrect'] as const) {
      const state = createGameState();
      startReadyGame(state);
      applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'spider' });
      resolveEndDay(state);
      applyGlobalAction(state, 'advance-raid');
      finishTrapOrBattleTurn(state);
      applyGlobalAction(state, 'advance-raid');
      const seducer = requireValue(
        state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'monster'),
      );
      seducer.combatStyle = 'lust';
      seducer.lustAttack = 40;
      resolveEncounter(state);
      expect(state.activeRaid?.raid.captureCause).toBe('lust');
      const pending = requireValue(state.activeRaid?.pendingCapture);
      const actKey = `capture:${state.activeRaid?.id}:${pending.id}`;
      const before = ensureSinState(state.player).taint.lust;

      applyGlobalAction(state, 'resolve-capture', { choice });

      const sin = ensureSinState(state.player);
      expect(sin.taint.lust).toBe(Math.min(100, before + SIN_TAINT_GAINS.captureService));
      expect(sin.grantedActs.filter((key) => key === actKey)).toHaveLength(1);
    }
  });

  it('refuses to overwrite an existing character on enslavement and creates nothing', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.reputation = 100;
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');
    const downed = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'raider'),
    );
    downed.hp = 1;
    finishTrapOrBattleTurn(state);
    const pending = requireValue(state.activeRaid?.pendingCapture);
    state.dungeon.characters.set(`raider-${pending.id}`, {
      id: `raider-${pending.id}`,
      type: 'raider',
      essential: false,
      adult: true,
      identity: { name: 'Existing', portrait: '', appearance: { portrait: '', traits: [] } },
      factionId: null,
      affiliations: [],
      personality: {
        temperament: 'determined', traits: [], qualities: [], flaws: [], fears: [], ambitions: [],
      },
      beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
      preferences: { liked: [], disliked: [], social: [], relationships: [], intimate: true },
      relationships: [],
      status: 'enslaved',
      history: [],
      seed: 1,
      originRaiderId: pending.id,
    });
    const slavesBefore = state.dungeon.slaves.size;
    const charactersBefore = state.dungeon.characters.size;

    expect(() => applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' })).toThrow(
      /already exists/,
    );
    expect(state.dungeon.slaves.size).toBe(slavesBefore);
    expect(state.dungeon.characters.size).toBe(charactersBefore);
    expect(state.activeRaid?.enslaved ?? 0).toBe(0);
  });

  it('reports an unassigned slave when no slave room is free', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.reputation = 100;
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    finishTrapOrBattleTurn(state);
    applyGlobalAction(state, 'advance-raid');
    const downed = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'raider'),
    );
    downed.hp = 1;
    finishTrapOrBattleTurn(state);
    for (const slot of state.slaveRooms) {
      const room = state.dungeon.rooms.get(slot.roomId);
      if (room === undefined) continue;
      room.occupants.push({
        kind: 'slave',
        id: 'blocker',
        slaveId: 'blocker',
      });
    }

    const result = applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    expect(result.warnings).toEqual(['no-free-room']);
    const enslaved = requireValue(
      [...state.dungeon.slaves.values()].find((slave) => slave.originRaiderId !== null),
    );
    expect(enslaved.roomId).toBeNull();
  });

  it('persists monster maxHp on placement and heals monsters at the end of the evening', () => {
    const state = createGameState();
    startReadyGame(state);
    const room = requireValue(state.dungeon.rooms.get('floor-2'));
    const monster = requireValue(room.occupants.find((occupant) => occupant.kind === 'monster'));
    if (monster.kind !== 'monster') {
      throw new Error('Expected a monster occupant.');
    }
    expect(monster.maxHp).toBe(monster.hp);

    monster.hp = 10;
    monster.effects = [{ id: 'horny', magnitude: 50, endsAt: 99 }];
    resolveEndDay(state);

    expect(monster.hp).toBe(monster.maxHp);
    expect(monster.effects).toEqual([]);
  });

  it('recovers an equipped defense slave through the recover-slave action and debits gold', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-2' });
    const slave = requireValue(state.dungeon.slaves.get('slave-2'));
    expect(slave.raidEquipped).toBe(true);
    const maxHp = requireValue(slave.raidMaxHp);
    slave.raidHp = 10;
    const goldBefore = state.dungeon.gold;

    applyGlobalAction(state, 'recover-slave', { slaveId: 'slave-2' });

    expect(slave.raidHp).toBe(maxHp);
    expect(state.dungeon.gold).toBe(goldBefore - 150n);

    expect(() => applyGlobalAction(state, 'recover-slave', { slaveId: 'slave-2' })).toThrow(
      'This slave does not need recovery.',
    );
    expect(() => applyGlobalAction(state, 'recover-slave', { slaveId: 'slave-1' })).toThrow(
      'Equip this slave for defense before caring for her.',
    );

    const equipped = requireValue(state.dungeon.slaves.get('slave-2'));
    equipped.raidHp = 10;
    resolveEndDay(state);
    expect(() => applyGlobalAction(state, 'recover-slave', { slaveId: 'slave-2' })).toThrow(
      'Finish the active raid before using other dungeon actions.',
    );
  });

  it('opens the Nexus prologue after start-game and walks the day beats', () => {
    const state = createGameState();
    startReadyGame(state);

    let narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative).toMatchObject({ stepId: 'prologue-awakening', speaker: 'Nexus' });
    expect(narrative.text).not.toMatch(/Kael|Vaelen|Miri|Sylas|survivant/i);
    expect(dungeonDto(state).storyFlags?.PROLOGUE_STARTED).toBe(true);

    applyGlobalAction(state, 'narrative-continue');
    narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative.stepId).toBe('prologue-bastion');

    applyGlobalAction(state, 'narrative-continue');
    narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative.stepId).toBe('prologue-inspection');

    applyGlobalAction(state, 'narrative-continue');
    expect(dungeonDto(state).narrative).toBeNull();

    applyGlobalAction(state, 'end-day');
    applyGlobalAction(state, 'advance-raid');
    narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative.stepId).toBe('prologue-trap');

    applyGlobalAction(state, 'narrative-continue');
    finishActiveRaid(state);
    narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative.stepId).toBe('prologue-report');
    expect(narrative.speaker).toBe('Nexus');
    expect(narrative.text).not.toMatch(/Kael|Vaelen|Miri|Sylas|survivant/i);
  });

  it('resolves the tutorial choice and completes the prologue without unlocking survivor quests', () => {
    const state = createGameState();
    startReadyGame(state);
    for (let step = 0; step < 3; step += 1) {
      applyGlobalAction(state, 'narrative-continue');
    }
    resolveEndDay(state);
    finishActiveRaid(state);
    applyGlobalAction(state, 'narrative-continue');

    const choiceStep = requireValue(dungeonDto(state).narrative);
    expect(choiceStep.stepId).toBe('prologue-choice');
    expect(choiceStep.choices.map((choice) => choice.id)).toEqual(['pragmatic', 'investigate']);

    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'narrative-choice', { choice: 'pragmatic' });
    expect(state.dungeon.gold).toBe(goldBefore + 10n);
    expect(dungeonDto(state).storyFlags?.FLAG_PRAGMATIC_LORD).toBe(true);

    const narrative = requireValue(dungeonDto(state).narrative);
    expect(narrative.stepId).toBe('prologue-abduction');
    expect(dungeonDto(state).storyFlags?.FLAG_KAEL_TAKEN).toBeUndefined();
    expect(dungeonDto(state).storyFlags?.FLAG_NTR_UNLOCKED).toBeUndefined();

    applyGlobalAction(state, 'narrative-continue');
    expect(dungeonDto(state).narrative).toBeNull();
    expect(dungeonDto(state).storyFlags?.PROLOGUE_DONE).toBe(true);

    expect(() => applyGlobalAction(state, 'narrative-continue')).toThrow(
      'There is no active narrative step to continue.',
    );
  });

  it('lets the player skip the tutorial and never replays the prologue beats', () => {
    const state = createGameState();
    startReadyGame(state);
    expect(dungeonDto(state).narrative).not.toBeNull();

    applyGlobalAction(state, 'skip-tutorial');

    expect(dungeonDto(state).narrative).toBeNull();
    expect(dungeonDto(state).storyFlags?.TUTORIAL_SKIPPED).toBe(true);
    expect(dungeonDto(state).storyFlags?.PROLOGUE_DONE).toBe(true);

    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    expect(dungeonDto(state).narrative).toBeNull();
    finishActiveRaid(state);
    expect(dungeonDto(state).narrative).toBeNull();
  });

  it('persists story flags and the narrative step through a save round-trip', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'narrative-continue');

    const restored = restoreSave(state, exportSave(state));

    expect(dungeonDto(restored).narrative?.stepId).toBe('prologue-bastion');
    expect(dungeonDto(restored).storyFlags?.PROLOGUE_STARTED).toBe(true);
  });

  it('trains a slave with lust sessions that grant experience through the lust stages', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });

    const before = state.dungeon.slaves.get('slave-1');
    if (before === undefined) throw new Error('Slave not found.');
    const goldBefore = state.dungeon.gold;
    const coherenceBefore = state.player.soul.coherence;
    const experienceBefore = before.experience;
    const fatigueBefore = before.fatigue;

    applyGlobalAction(state, 'train-slave-lust', { slaveId: 'slave-1' });
    applyGlobalAction(state, 'train-slave-lust', { slaveId: 'slave-1' });

    const slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    expect(slave).toBeDefined();
    // Mira has 71 obedience (60% resistance): each calm session adds floor(25 * 0.4) = 10 lust.
    expect(slave?.lust).toBe(20);
    expect(slave?.lustStage).toBe('calm');
    // Experience: 40 + 2 sessions * 20 XP (calm multiplier 1).
    expect(slave?.experience).toBe(experienceBefore + 40);
    expect(slave?.fatigue).toBe(fatigueBefore + 20);
    expect(state.dungeon.gold).toBe(goldBefore);
    expect(state.player.soul.coherence).toBe(coherenceBefore - 4);
  });

  it('refuses LUST training at 1 COH without mutating resources or the slave', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    const slave = state.dungeon.slaves.get('slave-1');
    if (slave === undefined) throw new Error('Slave not found.');
    state.player.soul.coherence = 1;
    const before = { ...slave };
    const goldBefore = state.dungeon.gold;
    const versionBefore = state.dungeon.version;

    expect(() => applyGlobalAction(state, 'train-slave-lust', { slaveId: slave.id })).toThrow(/cohérence/i);

    expect(state.dungeon.gold).toBe(goldBefore);
    expect(state.player.soul.coherence).toBe(1);
    expect(state.dungeon.version).toBe(versionBefore);
    expect(slave).toEqual(before);
  });

  it('resolves the daily task of a courtesan into gold, lust and experience', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    applyGlobalAction(state, 'assign-slave-job', { slaveId: 'slave-1', job: 'courtesan' });
    applyGlobalAction(state, 'assign-slave-task', { slaveId: 'slave-1', taskId: 'entertain-guests' });

    resolveEndDay(state);

    const taskDelta = state.dungeon.ledger
      .filter((entry) => entry.reason === 'task:slave-1:entertain-guests')
      .reduce((total, entry) => total + entry.delta, 0n);
    // Charm 62 -> 80 + 10 * 62 gold.
    expect(taskDelta).toBe(700n);
    const slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    expect(slave?.experience).toBe(55);
    // +15 lust from the task, -5 overnight decay.
    expect(slave?.lust).toBe(10);
  });

  it('clears the daily task when the slave changes duty', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    applyGlobalAction(state, 'assign-slave-job', { slaveId: 'slave-1', job: 'courtesan' });
    applyGlobalAction(state, 'assign-slave-task', { slaveId: 'slave-1', taskId: 'entertain-guests' });

    applyGlobalAction(state, 'assign-slave-job', { slaveId: 'slave-1', job: 'caretaker' });

    const slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    expect(slave?.task ?? null).toBeNull();
    expect(slave?.job).toBe('caretaker');
  });

  it('refuses lust training while the slave is broken at 100 lust', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    const entity = state.dungeon.slaves.get('slave-1');
    if (entity === undefined) {
      throw new Error('Slave not found.');
    }
    entity.lust = 100;

    expect(() => applyGlobalAction(state, 'train-slave-lust', { slaveId: 'slave-1' })).toThrow(
      'completely overwhelmed',
    );
    expect(dungeonDto(state).gold).toBe('1000');
  });

  it('equips items with passive bonuses and enforces the two-item limit', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-1' });

    applyGlobalAction(state, 'give-slave-item', { slaveId: 'slave-1', itemId: 'warding-talisman' });

    let slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    expect(slave?.equipment).toEqual(['warding-talisman']);
    // 30 + 10 * level 2 + 3 * will 6 + 15 defense HP.
    expect(slave?.raidMaxHp).toBe(83);
    expect(dungeonDto(state).gold).toBe('400');

    applyGlobalAction(state, 'give-slave-item', { slaveId: 'slave-1', itemId: 'perfume-vial' });
    expect(() =>
      applyGlobalAction(state, 'give-slave-item', { slaveId: 'slave-1', itemId: 'silk-collar' }),
    ).toThrow('at most 2 items');

    applyGlobalAction(state, 'remove-slave-item', { slaveId: 'slave-1', itemId: 'warding-talisman' });
    slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    expect(slave?.equipment).toEqual(['perfume-vial']);
    expect(slave?.raidMaxHp).toBe(68);
  });

  it('posts a slave to a lust monster room for nightly lust experience and recalls her', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'wizard' });
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    applyRoomAction(state, 'floor-3', 'post-slave', { slaveId: 'slave-1' });

    expect(state.dungeon.slaves.get('slave-1')?.roomId).toBe('floor-3');

    resolveEndDay(state);

    const slave = listSlaveDtos(state).find((item) => item.id === 'slave-1');
    // Wizard lustAttack 8 -> max(5, round(8 / 2)) = 5 lust, no overnight decay while posted.
    expect(slave?.lust).toBe(5);
    expect(slave?.corruption).toBe(19);
    // 10 XP + 5 * calm multiplier 1.
    expect(slave?.experience).toBe(55);

    finishActiveRaid(state);
    applyGlobalAction(state, 'return-to-dungeon');
    applyRoomAction(state, 'floor-3', 'recall-slave', {});
    expect(state.dungeon.slaves.get('slave-1')?.roomId).toBeNull();
  });
});

describe('rpg rules reliability', () => {
  it('migrates legacy saves missing stat points, skills and training points', () => {
    const state = createGameState();
    startReadyGame(state);
    const legacy = JSON.parse(exportSave(state)) as Record<string, unknown>;
    const player = legacy.player as Record<string, unknown>;
    delete player.statPoints;
    delete player.skillPoints;
    delete player.skills;
    delete player.spellRanks;
    delete player.equippedSkillIds;
    delete legacy.researchLevel;
    const dungeon = legacy.dungeon as Record<string, unknown>;
    const slaveEntries = (dungeon.slaves as { value: Array<[string, Record<string, unknown>]> }).value;
    for (const [, slave] of slaveEntries) {
      delete slave.skills;
      delete slave.trainingPoints;
      delete slave.experience;
      delete slave.level;
    }

    const restored = restoreSave(state, JSON.stringify(legacy));

    expect(restored.player.statPoints).toBe(0);
    expect(restored.player.skillPoints).toBe(0);
    expect(restored.player.skills).toEqual({});
    expect(restored.researchLevel).toBe(0);
    for (const slave of restored.dungeon.slaves.values()) {
      expect(slave.skills).toEqual({});
      expect(slave.trainingPoints).toBe(0);
      expect(slave.level ?? 1).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps allocated hero stats and research through a save roundtrip', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.statPoints = 3;
    const strengthBefore = state.player.stats.strength;
    const magicBefore = state.player.stats.magic;
    applyGlobalAction(state, 'allocate-stat', { stat: 'strength' });
    applyGlobalAction(state, 'allocate-stat', { stat: 'magic' });
    state.dungeon.gold += 10_000n;
    applyGlobalAction(state, 'upgrade-research');

    const restored = restoreSave(state, exportSave(state));

    expect(restored.player.stats.strength).toBe(strengthBefore + 1);
    expect(restored.player.stats.magic).toBe(magicBefore + 1);
    expect(restored.player.statPoints).toBe(1);
    expect(restored.researchLevel).toBe(1);
    expect(
      sumLedger(restored.dungeon.ledger.filter((entry) => entry.reason === 'research:1')),
    ).toBe(-1500n);
  });

  it('rejects saves with a negative gold balance', () => {
    const state = createGameState();
    startReadyGame(state);
    const corrupted = JSON.parse(exportSave(state)) as {
      dungeon: { gold: { value: string } };
    };
    corrupted.dungeon.gold.value = '-100';
    expect(() => restoreSave(state, JSON.stringify(corrupted))).toThrow(TypeError);
  });

  it('rejects saves with malformed ledger entries', () => {
    const state = createGameState();
    startReadyGame(state);
    const corrupted = JSON.parse(exportSave(state)) as {
      dungeon: { ledger: Record<string, unknown>[] };
    };
    corrupted.dungeon.ledger = [
      ...corrupted.dungeon.ledger.filter((entry) => typeof entry.id === 'string'),
      { id: 'ghost', delta: 100n },
    ];
    expect(() => restoreSave(state, JSON.stringify(corrupted))).toThrow(TypeError);
  });

  it('rejects saves with an unsupported version', () => {
    const state = createGameState();
    startReadyGame(state);
    const future = JSON.parse(exportSave(state)) as Record<string, unknown>;
    future.version = 4;
    expect(() => restoreSave(state, JSON.stringify(future))).toThrow(TypeError);
  });

  it('spends slave training points on characteristics and refreshes raid vitals', () => {
    const state = createGameState();
    startReadyGame(state);
    const mira = requireValue(state.dungeon.slaves.get('slave-1'));
    expect(mira.stats.will).toBe(6);
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: mira.id });
    const maxHpBefore = requireValue(mira.raidMaxHp);

    applyGlobalAction(state, 'train-slave-stat', { slaveId: mira.id, stat: 'will' });

    expect(mira.stats.will).toBe(7);
    expect(mira.trainingPoints).toBe(0);
    expect(mira.raidMaxHp).toBe(maxHpBefore + 3);

    expect(() =>
      applyGlobalAction(state, 'train-slave-stat', { slaveId: mira.id, stat: 'will' }),
    ).toThrow('Not enough Training Points');
    expect(() =>
      applyGlobalAction(state, 'train-slave-stat', { slaveId: mira.id, stat: 'charisma' }),
    ).toThrow('A slave and a valid characteristic are required.');
  });

  it('resets the current task when a slave changes duty', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave');
    const mira = requireValue(state.dungeon.slaves.get('slave-1'));
    expect(mira.assignedAt).not.toBeNull();

    state.services.jobs.assign(state.dungeon, mira.id, 'courtesan');

    expect(mira.job).toBe('courtesan');
    expect(mira.assignedAt).toBeNull();
  });

  it('derives ally lust capacity and resistances from charm, obedience and stats', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-1' });
    resolveEndDay(state);
    const ally = requireValue(state.activeRaid?.allies.find((item) => item.id === 'slave-1'));
    const mira = requireValue(state.dungeon.slaves.get('slave-1'));

    expect(ally.maxLust).toBe(60 + Math.floor(mira.charm / 2));
    expect(ally.resistances.control).toBe(
      Math.min(80, 6 + Math.floor(7 / 3) + Math.floor(7 / 3) + Math.floor(mira.obedience / 4)),
    );
    expect(ally.resistances.lust).toBe(
      Math.min(80, 6 + Math.floor(8 / 3) + Math.floor(mira.charm / 5)),
    );
  });
});

describe('invasion composition', () => {
  function seededRaidState(playerLevel: number, researchLevel: number): ReturnType<typeof createGameState> {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = playerLevel;
    state.researchLevel = researchLevel;
    state.threat = 100;
    state.dungeon.reputation = 300;
    state.difficulty = 'brutal';
    return state;
  }

  it('never lets raiders exceed the player level plus two', () => {
    const state = seededRaidState(1, 3);
    resolveEndDay(state);

    expect(state.activeRaid).not.toBeNull();
    expect(state.activeRaid!.raiderLevel).toBeLessThanOrEqual(state.player.level + 2);
    expect(state.activeRaid!.raiderLevel).toBe(3);
    const plannedLevels = state.activeRaid!.raiderLevels.map((bonus) => bonus + 1);
    expect(plannedLevels.every((level) => level <= state.player.level + 2)).toBe(true);
    expect(plannedLevels.reduce((total, level) => total + raiderThreatCost(level), 0))
      .toBeLessThanOrEqual(invasionThreatBudget({
        playerLevel: state.player.level,
        difficulty: state.difficulty,
        searchHeat: state.searchHeat,
        researchLevel: state.researchLevel,
      }));
    expect(state.activeRaid!.world.events.find((event) => event.type === 'RAID_STARTED')?.payload)
      .toMatchObject({
        threatBudget: expect.any(Number),
        threatCost: expect.any(Number),
        levels: expect.any(String),
      });
  });

  it('keeps randomized raider levels within the threat budget and player cap', () => {
    const state = seededRaidState(12, 0);
    resolveEndDay(state);
    const base = state.activeRaid!;

    const stronger = seededRaidState(12, 2);
    resolveEndDay(stronger);

    for (const raid of [base, stronger.activeRaid!]) {
      expect(raid.raiderLevels.every((bonus) => bonus + 1 >= 1 && bonus + 1 <= state.player.level + 2)).toBe(true);
      expect(raid.raiderLevels.reduce((total, bonus) => total + bonus + 1, 0))
        .toBeLessThanOrEqual(invasionThreatBudget({
          playerLevel: state.player.level,
          difficulty: state.difficulty,
          searchHeat: state.searchHeat,
          researchLevel: raid === base ? 0 : 2,
        }));
    }
  });

  it('plans raiders of different levels across one invasion', () => {
    const state = seededRaidState(12, 0);
    resolveEndDay(state);

    const levels = state.activeRaid!.raiderLevels;
    expect(state.activeRaid!.raiderCount).toBe(3);
    expect(new Set(levels).size).toBeGreaterThan(1);
    for (const bonus of levels) {
      expect(bonus).toBeGreaterThanOrEqual(0);
    }
    expect(state.activeRaid!.raiderLevel).toBeLessThanOrEqual(state.player.level + 2);
  });

  it('charges gold for research and exposes it in the dungeon summary', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 1_000n;

    expect(() => applyGlobalAction(state, 'upgrade-research')).toThrow('Not enough Gold.');

    state.dungeon.gold = 2_000n;
    applyGlobalAction(state, 'upgrade-research');
    expect(state.researchLevel).toBe(1);
    expect(state.dungeon.gold).toBe(500n);
    expect(dungeonDto(state).researchLevel).toBe(1);

    expect(dungeonDto(state).actions.map((action) => action.label)).toContain(
      'Research · Level 2 (4000 Gold)',
    );

    state.researchLevel = 3;
    expect(() => applyGlobalAction(state, 'upgrade-research')).toThrow(
      'Research is already mastered.',
    );
  });

  it('lets every monster be purchased with a positive cost', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 5_000n;
    for (const room of state.dungeon.rooms.values()) {
      room.occupants = [];
    }
    applyGlobalAction(state, 'open-dungeon-manager');
    for (const title of ['Tentacle Horror', 'Incubus']) {
      const roomDto = listDungeonRoomDtos(state).find((item) => item.occupants.length === 0);
      const actions = requireValue(roomDto).actions;
      const action = requireValue(
        actions.find(
          (item) => item.id === 'place-monster' && item.label.startsWith(`${title} ·`),
        ),
      );
      expect(action.label).toMatch(/Gold$/);
      expect(action.label).not.toContain('undefined');
      expect(action.enabled).toBe(true);
    }
  });
});

describe('buildings, crafting and management loops', () => {
  it('rolls back a failed night setup including the ledger and deterministic counters', () => {
    const state = createGameState();
    startReadyGame(state);
    state.floorRoomIds.push('missing-room');
    const before = exportSave(state);
    expect(() => resolveEndDay(state)).toThrow();
    expect(exportSave(state)).toBe(before);
  });

  it('applies workshop guards before spending either currency', () => {
    const state = createGameState();
    startReadyGame(state);
    grantMaterials(state, 0);
    const workshop = requireValue(dungeonDto(state).buildings.find(b => b.id === 'workshop'));
    expect(workshop.upkeep).toBe('0');
    expect(workshop.action.enabled).toBe(false);
    const before = exportSave(state);
    expect(() => applyGlobalAction(state, workshop.action.id, workshop.action.payload)).toThrow('Materials');
    expect(exportSave(state)).toBe(before);
  });

  it('replays three invasions across successive save and load cycles', () => {
    const initial = createGameState();
    startReadyGame(initial);
    let restored = restoreSave(initial, exportSave(initial));
    for (let day = 0; day < 3; day++) {
      for (const state of [initial, restored]) {
        resolveEndDay(state);
        const balance = state.dungeon.gold;
        const tick = state.clockTick();
        expect(() => resolveEndDay(state)).toThrow('active raid');
        expect(state.dungeon.gold).toBe(balance);
        expect(state.clockTick()).toBe(tick);
        finishActiveRaid(state);
        applyGlobalAction(state, 'return-to-dungeon');
      }
      expect(exportSave(restored)).toBe(exportSave(initial));
      restored = restoreSave(restored, exportSave(restored));
    }
  });
  it('constructs and upgrades buildings with gold and materials', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 2_000n;
    grantMaterials(state, 100);

    const dto = dungeonDto(state);
    expect(dto.materials).toBe(100);
    const workshop = requireValue(dto.buildings?.find((item) => item.id === 'workshop'));
    expect(workshop.built).toBe(false);
    expect(workshop.action.id).toBe('construct-building');
    expect(workshop.action.enabled).toBe(true);

    // Le Quarry est verrouillé tant que l'atelier n'est pas construit.
    const quarry = requireValue(dto.buildings?.find((item) => item.id === 'quarry'));
    expect(quarry.action.enabled).toBe(false);
    expect(quarry.action.disabledReason).toContain('Workshop');

    applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
    const afterBuild = requireValue(
      dungeonDto(state).buildings?.find((item) => item.id === 'workshop'),
    );
    expect(afterBuild.built).toBe(true);
    expect(afterBuild.level).toBe(1);
    // 2000 - 400 or, 100 - 10 matériaux.
    expect(state.dungeon.gold).toBe(1_600n);
    expect(state.dungeon.materials).toBe(90);

    applyGlobalAction(state, 'upgrade-building', { buildingId: 'workshop' });
    expect(requireValue(dungeonDto(state).buildings?.find((item) => item.id === 'workshop')).level).toBe(2);
    expect(state.dungeon.gold).toBe(1_000n);
    expect(state.dungeon.materials).toBe(70);

    // Déjà construit : construction refusée.
    expect(() => applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' })).toThrow(
      'not available',
    );
  });

  it('refuses upgrading a building that has not been constructed', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 10_000n;
    grantMaterials(state, 120);
    const gold = state.dungeon.gold;
    const materials = state.dungeon.materials;

    expect(() => applyGlobalAction(state, 'upgrade-building', { buildingId: 'workshop' })).toThrow(
      'not available',
    );
    expect(state.dungeon.gold).toBe(gold);
    expect(state.dungeon.materials).toBe(materials);
    expect(state.buildings.get('workshop')).toBe(0);
  });

  it('crafts items into the workshop stock and equips them for free', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 1_000n;
    grantMaterials(state, 50);

    // Sans atelier : recette verrouillée.
    expect(() =>
      applyGlobalAction(state, 'craft-item', { recipeId: 'craft-silk-collar' }),
    ).toThrow('Requires Workshop level 1.');

    applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });

    // Réduction or : 180 - 5% = 171.
    applyGlobalAction(state, 'craft-item', { recipeId: 'craft-silk-collar' });
    expect(state.dungeon.gold).toBe(1_000n - 400n - 171n);
    expect(state.dungeon.materials).toBe(50 - 10 - 6);

    // La recette de niveau 3 reste verrouillée au niveau 1.
    expect(() =>
      applyGlobalAction(state, 'craft-item', { recipeId: 'craft-iron-cincture' }),
    ).toThrow('Requires Workshop level 3.');

    // L'item crafté équipe gratuitement, via le stock.
    applyGlobalAction(state, 'give-slave-item', { slaveId: 'slave-1', itemId: 'silk-collar' });
    const slave = requireValue(state.dungeon.slaves.get('slave-1'));
    expect(slave.equipment).toContain('silk-collar');
    expect(state.dungeon.gold).toBe(1_000n - 400n - 171n);

    // Épuisement du stock : l'achat classique reprend (or restant 429 ≥ 300).
    applyGlobalAction(state, 'give-slave-item', { slaveId: 'slave-2', itemId: 'silk-collar' });
    expect(state.dungeon.gold).toBe(1_000n - 400n - 171n - 300n);
    expect(requireValue(state.dungeon.slaves.get('slave-2')).equipment).toContain('silk-collar');
  });

  it('runs the daily building loops: production, gather task, upkeep and storage cap', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 5_000n;
    grantMaterials(state, 100);

    applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
    applyGlobalAction(state, 'construct-building', { buildingId: 'quarry' });
    applyGlobalAction(state, 'construct-building', { buildingId: 'storeroom' });
    applyGlobalAction(state, 'construct-building', { buildingId: 'bathhouse' });

    // Une slave maintenance récolte des matériaux.
    applyGlobalAction(state, 'assign-slave-job', { slaveId: 'slave-2', job: 'maintenance' });
    const rooms = listSlaveRoomDtos(state);
    const slaveRoom = rooms.find((room) => room.built !== false && room.category === 'slave_room');
    applyRoomAction(state, requireValue(slaveRoom).id, 'assign-slave', { slaveId: 'slave-2' });
    applyGlobalAction(state, 'assign-slave-task', { slaveId: 'slave-2', taskId: 'gather-materials' });

    // Entretien des bâtiments tracé dans le ledger (1 niveau chacun : 12+10+8+10 = 40).
    const result = resolveEndDay(state);
    const buildingUpkeepEntries = state.dungeon.ledger.filter((entry) =>
      entry.reason === 'building-upkeep',
    );
    expect(buildingUpkeepEntries.length).toBeGreaterThan(0);
    expect(buildingUpkeepEntries.at(-1)?.delta).toBe(-40n);
    // Production : quarry 4 + workshop 2 + gather-materials 3 = 9 matériaux.
    expect(result.dungeon.materials).toBe(100 - 28 + 9);
  });

  it('keeps buildings and materials through a save round-trip', () => {
    const state = createGameState();
    startReadyGame(state);
    state.dungeon.gold = 2_000n;
    grantMaterials(state, 80);
    applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
    applyGlobalAction(state, 'craft-item', { recipeId: 'craft-silk-collar' });

    const restored = restoreSave(state, exportSave(state));
    expect(requireValue(restored.buildings.get('workshop'))).toBe(1);
    expect(restored.dungeon.materials).toBe(state.dungeon.materials);
    expect(restored.itemStock['silk-collar']).toBe(1);

    // Une vieille sauvegarde sans bâtiments démarre au niveau 0.
    const legacy = exportSave(state);
    const parsed = JSON.parse(legacy, (key, value) => value) as Record<string, unknown>;
    delete parsed.buildings;
    delete parsed.itemStock;
    parsed.dungeon = { ...(parsed.dungeon as Record<string, unknown>), materials: undefined };
    delete parsed.domainInventory;
    const migrated = restoreSave(state, JSON.stringify(parsed));
    expect(migrated.buildings.get('workshop')).toBe(0);
    expect(migrated.dungeon.materials).toBe(0);
  });

  it('drops unknown or unsafe item-stock entries during restoration', () => {
    const state = createGameState();
    startReadyGame(state);
    const snapshot = JSON.parse(exportSave(state)) as Record<string, unknown>;
    snapshot.itemStock = { 'silk-collar': 2, unknown: 9, 'warding-talisman': -1, perfume: 1.5 };

    const restored = restoreSave(state, JSON.stringify(snapshot));
    expect(restored.itemStock).toEqual({ 'silk-collar': 2 });
  });

  it('walks the real phase machine: setup, management, raid, raid-result, next management', () => {
    const state = createGameState();
    expect(gamePhaseOf(state)).toBe('setup');
    expect(() => resolveEndDay(state)).toThrow('one trap');
    expect(() => applyGlobalAction(state, 'advance-raid')).toThrow('no active raid');

    startReadyGame(state);
    expect(gamePhaseOf(state)).toBe('management');
    expect(state.activeRaid).toBeNull();

    resolveEndDay(state);
    expect(gamePhaseOf(state)).toBe('raid');
    expect(() => resolveEndDay(state)).toThrow('active raid');
    expect(state.day).toBe(1);

    finishActiveRaid(state);
    expect(gamePhaseOf(state)).toBe('raid-result');
    expect(() => resolveEndDay(state)).toThrow('raid');

    applyGlobalAction(state, 'return-to-dungeon');
    expect(gamePhaseOf(state)).toBe('management');
    expect(state.day).toBe(2);
    expect(state.activeRaid).toBeNull();

    resolveEndDay(state);
    expect(gamePhaseOf(state)).toBe('raid');
    expect(state.day).toBe(2);
  });

  it('keeps the phase machine consistent through a save round trip between raids', () => {
    const state = createGameState();
    startReadyGame(state);
    resolveEndDay(state);
    finishActiveRaid(state);
    expect(gamePhaseOf(state)).toBe('raid-result');
    expect(gamePhaseOf(restoreSave(createGameState(), exportSave(state)))).toBe('raid-result');

    applyGlobalAction(state, 'return-to-dungeon');
    expect(gamePhaseOf(state)).toBe('management');
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(gamePhaseOf(restored)).toBe('management');
    expect(restored.day).toBe(state.day);
    resolveEndDay(restored);
    expect(gamePhaseOf(restored)).toBe('raid');
    expect(restored.day).toBe(state.day);
    finishActiveRaid(restored);
    applyGlobalAction(restored, 'return-to-dungeon');
    expect(restored.day).toBe(state.day + 1);
  });
});

describe('full non-regression playthrough', () => {
  it('plays a complete game: setup, management, city, commanded raid, save/load, next day', () => {
    const state = createGameState();
    startReadyGame(state);
    expect(gamePhaseOf(state)).toBe('management');

    applyGlobalAction(state, 'hold-scene', {
      slaveId: requireValue(listSlaveDtos(state).find((slave) => slave.name === 'Mira')).id,
      sceneId: 'tender-night',
    });

    applyCityCommand(state, 'city-explore', { requestId: 'play-explore' });
    if (state.city.pendingEvent !== null) {
      const event = requireValue(cityEventById(state.city.pendingEvent.definitionId));
      const narrowed = state.city.pendingEvent.narrowedChoices;
      const choice = event.choices.find(
        (candidate) => narrowed === undefined || narrowed.includes(candidate.id),
      );
      applyCityCommand(state, 'city-resolve-event', {
        requestId: 'play-event',
        eventId: state.city.pendingEvent.id,
        choiceId: requireValue(choice).id,
      });
      expect(state.city.pendingEvent).toBeNull();
    }

    resolveEndDay(state);
    expect(gamePhaseOf(state)).toBe('raid');
    let commandedActs = 0;
    let monsterCommandEvents = 0;
    for (let step = 0; step < 2_048; step += 1) {
      const active = state.activeRaid;
      if (active?.complete) {
        break;
      }
      if (active?.raid.battle !== null && active?.raid.battle !== undefined) {
        const view = requireValue(dungeonDto(state).raid);
        const command = requireValue(view.battle).actions.find(
          (action) => action.id === 'battle-command' && action.enabled,
        );
        if (command !== undefined) {
          applyGlobalAction(state, 'battle-command', command.payload);
          commandedActs += 1;
        }
        if ((state.raidEvents.get(active.id) ?? []).some((event) => event.type === 'MONSTER_COMMAND')) {
          monsterCommandEvents += 1;
        }
        finishTrapOrBattleTurn(state);
        continue;
      }
      if (active?.raid.trapEncounter !== null && active?.raid.trapEncounter !== undefined) {
        finishTrapOrBattleTurn(state);
        continue;
      }
      if (active?.pendingCapture !== null && active?.pendingCapture !== undefined) {
        applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
        continue;
      }
      if (active === undefined || active === null) {
        break;
      }
      applyGlobalAction(state, active.world.blocked === null ? 'advance-raid' : 'continue-raid');
    }
    expect(commandedActs).toBeGreaterThan(0);
    expect(monsterCommandEvents).toBeGreaterThan(0);
    expect(state.activeRaid?.complete).toBe(true);

    applyGlobalAction(state, 'return-to-dungeon');
    expect(gamePhaseOf(state)).toBe('management');
    expect(state.day).toBe(2);
    expect(state.dungeon.gold >= 0n).toBe(true);
    const enslaved = listSlaveDtos(state).filter((slave) => slave.originRaiderId !== null);
    for (const slave of enslaved) {
      expect(slave.level).toBeGreaterThan(0);
    }

    const restored = restoreSave(createGameState(), exportSave(state));
    expect(gamePhaseOf(restored)).toBe('management');
    expect(restored.day).toBe(2);
    expect(restored.city.minuteOfDay).toBe(state.city.minuteOfDay);
    resolveEndDay(restored);
    expect(gamePhaseOf(restored)).toBe('raid');
  });
});
