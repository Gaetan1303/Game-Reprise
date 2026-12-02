import { describe, expect, it } from 'vitest';
import {
  amenityDetailDto,
  amenitiesDto,
  applyGlobalAction,
  applyRoomAction,
  createGameState,
  dungeonDto,
  getRaidReport,
  listDungeonRoomDtos,
  listRaidReports,
  listSlaveDtos,
  listSlaveRoomDtos,
  resolveEndDay,
  townDto,
  townLocationDto,
} from './gameState.js';
import { sumLedger } from '../../../packages/domain/src/services.js';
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
  applyGlobalAction(state, 'start-game');
}

function finishActiveRaid(state: ReturnType<typeof createGameState>): void {
  for (let command = 0; command < 1_024; command += 1) {
    const active = state.activeRaid;
    if (active?.complete) {
      return;
    }
    if (active?.pendingCapture !== null && active?.pendingCapture !== undefined) {
      applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    } else {
      applyGlobalAction(state, active?.world.blocked === null ? 'advance-raid' : 'continue-raid');
    }
  }
  throw new Error('Raid did not finish within the test command bound.');
}

function requireValue<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('Expected value was not found.');
  }
  return value;
}

describe('game state and room actions', () => {
  it('starts by requiring a free trap and monster in two different rooms', () => {
    const state = createGameState();
    const rooms = listSlaveRoomDtos(state);

    expect(dungeonDto(state)).toMatchObject({
      name: 'Helliyard',
      gold: '1000',
      level: 1,
      le: 1,
      energy: 1,
      mana: 3,
      day: 1,
      reputation: 0,
      threat: 0,
      view: 'starter-setup',
    });
    expect(dungeonDto(state).actions).toContainEqual(
      expect.objectContaining({ id: 'start-game', enabled: false }),
    );
    expect(dungeonDto(state).actions).toContainEqual(
      expect.objectContaining({
        id: 'set-difficulty',
        label: 'Normal · Selected',
        payload: { difficulty: 'normal' },
      }),
    );
    expect(listDungeonRoomDtos(state)[0]?.actions).toContainEqual(
      expect.objectContaining({ id: 'place-trap', label: 'Free · Snare', enabled: true }),
    );
    expect(rooms).toHaveLength(10);
    expect(rooms[0]).toMatchObject({ title: 'Room One', built: true });
    expect(rooms[1]).toMatchObject({
      title: 'Room Two',
      built: false,
      cost: '200',
      actions: [{ id: 'build-room', enabled: true }],
    });
    expect(rooms[2]).toMatchObject({ title: 'Room Three', cost: '400' });

    applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
    expect(listDungeonRoomDtos(state)[1]?.actions).toContainEqual(
      expect.objectContaining({ id: 'place-monster', enabled: true }),
    );
    expect(listDungeonRoomDtos(state)[1]?.actions).not.toContainEqual(
      expect.objectContaining({ id: 'place-trap' }),
    );
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    expect(dungeonDto(state).actions).toContainEqual(
      expect.objectContaining({ id: 'start-game', enabled: true }),
    );
    expect(dungeonDto(state).gold).toBe('1000');

    applyGlobalAction(state, 'start-game');
    expect(dungeonDto(state).view).toBe('main-menu');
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
      applyGlobalAction(state, 'start-game');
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
    applyGlobalAction(state, 'advance-raid');
    const raiderName = state.activeRaid!.raid.raider.name;
    const damageResistance = state.activeRaid!.raid.raider.resistances.damage;
    const beforeSpell = state.activeRaid!.raid.raider.hp;
    applyGlobalAction(state, 'cast-spell', { spellId: 'ember-bolt' });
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
      magnitude: Math.floor(12 * (100 - damageResistance) / 100),
    });
    expect(events.some((event) => event.type === 'SPELL_CAST')).toBe(true);
    expect(events.find((event) => event.type === 'SPELL_CAST')?.payload).toMatchObject({
      raiderImage: '/images/descendant/mission/raider.webp',
      raiderName,
    });
    expect(listDungeonRoomDtos(state)[2]?.occupant).toMatchObject({ kind: 'trap' });
    applyGlobalAction(state, 'return-to-dungeon');
    expect(dungeonDto(state).view).toBe('main-menu');
  });

  it('navigates between the main menu, town and an available location', () => {
    const state = createGameState();
    startReadyGame(state);

    expect(dungeonDto(state).actions.map((action) => action.label)).toEqual([
      'Dungeon Manager',
      'Slave Rooms',
      'Amenities',
      'Town',
      'Guidebook',
      'Slave Packs',
      'Save / Load',
      'End Day',
    ]);
    expect(dungeonDto(state).navigation?.map((action) => action.id)).toContain('open-raid-diary');
    applyGlobalAction(state, 'open-town');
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

    applyGlobalAction(state, 'return-to-dungeon');
    applyGlobalAction(state, 'open-raid-diary');
    expect(dungeonDto(state).view).toBe('raid-diary');
  });

  it('purchases an available market slave through the server-authoritative offer', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'open-town');
    const market = townDto(state).locations.find((location) => location.id === 'slave-market');
    applyGlobalAction(state, 'enter-town-location', market!.action.payload);

    const offer = townLocationDto(state).offers?.[0];
    expect(offer?.action.enabled).toBe(true);
    applyGlobalAction(state, offer!.action.id, offer!.action.payload);

    expect(dungeonDto(state).gold).toBe('600');
    expect(state.dungeon.slaves.get('market-slave-1')).toMatchObject({
      name: 'Nina',
      roomId: 'cell-1',
    });
    expect(townLocationDto(state).offers).toHaveLength(1);
    expect(townLocationDto(state).offers?.[0]?.action.enabled).toBe(false);
    expect(sumLedger(state.dungeon.ledger)).toBe(state.dungeon.gold);
  });

  it('buys and prepares spells before the raid', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'open-town');
    const arcaneEmporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, arcaneEmporium.action.id, arcaneEmporium.action.payload);
    const spellOffer = requireValue(townLocationDto(state).offers?.find(
      (offer) => offer.id === 'siren-call',
    ));
    expect(spellOffer.action.enabled).toBe(true);
    applyGlobalAction(state, spellOffer.action.id, spellOffer.action.payload);
    expect(state.knownSpellIds.has('siren-call')).toBe(true);

    applyGlobalAction(state, 'main-menu');
    applyGlobalAction(state, 'open-amenities');
    const quarters = requireValue(amenitiesDto(state).find(
      (amenity) => amenity.id === 'player-quarters',
    ));
    applyGlobalAction(state, quarters.action.id, quarters.action.payload);
    const spell = requireValue(amenityDetailDto(state).spellbook?.find(
      (entry) => entry.id === 'siren-call',
    ));
    expect(spell.action.enabled).toBe(true);
    applyGlobalAction(state, spell.action.id, spell.action.payload);

    expect(amenityDetailDto(state).spellbook?.find((entry) => entry.id === 'siren-call'))
      .toMatchObject({ known: true, prepared: true });
    applyGlobalAction(state, 'main-menu');
    resolveEndDay(state);
    expect(state.activeRaid?.raid.spells.map((prepared) => prepared.id)).toContain('siren-call');
  });

  it('purchases a Mana Phial from the Treasure Shop', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'open-town');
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

  it('blocks market purchases when no slave room is available', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-1' });
    applyGlobalAction(state, 'open-town');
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
