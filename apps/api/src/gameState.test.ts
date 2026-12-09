import { describe, expect, it } from 'vitest';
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
    } else if (active?.raid.battle !== null || active?.raid.trapEncounter !== null) {
      applyGlobalAction(state, 'end-battle-turn');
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
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');
    while (state.activeRaid!.raid.battle !== null) {
      applyGlobalAction(state, 'end-battle-turn');
    }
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
      'Research · Level 1 (1500 Gold)',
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
    const lockedEmporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, lockedEmporium.action.id, lockedEmporium.action.payload);
    const lockedOffer = requireValue(townLocationDto(state).offers?.find(
      (offer) => offer.id === 'siren-call',
    ));
    expect(lockedOffer.action.enabled).toBe(false);
    expect(lockedOffer.action.disabledReason).toBe('Requires level 2.');
    applyGlobalAction(state, 'main-menu');
    state.player.level = 2;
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
      classId: 'warden',
      level: 1,
      experience: 0,
      experienceToNextLevel: 100,
      statPoints: 0,
      skillPoints: 0,
      portrait: { id: null, url: null },
    });
    expect(hero.stats.map((stat) => stat.id)).toEqual(['might', 'cunning', 'arcane']);
    expect(hero.stats.every((stat) => stat.value === 2)).toBe(true);
    expect(hero.portraits.find((portrait) => portrait.id === 'knight')).toMatchObject({
      url: '/images/classes/knight/average/0.webp',
      selected: false,
      action: expect.objectContaining({ id: 'set-portrait', enabled: true }),
    });
    const lockedSkill = requireValue(hero.skills.find((skill) => skill.id === 'iron-logistics'));
    expect(lockedSkill).toMatchObject({
      unlocked: false,
      equipped: false,
      rank: 0,
      maxRank: 3,
      requiredLevel: 2,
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
    expect(() => applyGlobalAction(state, 'allocate-stat', { stat: 'might' })).toThrow(
      'No Stat Points are available. Level up to gain more.',
    );

    state.player.experience = 90;
    resolveEndDay(state);
    state.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    applyGlobalAction(state, 'return-to-dungeon');

    expect(dungeonDto(state).hero).toMatchObject({
      level: 2,
      statPoints: 2,
      skillPoints: 1,
    });
    const mightAction = requireValue(
      dungeonDto(state).hero?.stats.find((stat) => stat.id === 'might'),
    ).action;
    applyGlobalAction(state, mightAction.id, mightAction.payload);
    expect(state.player.stats.might).toBe(3);
    expect(state.player.statPoints).toBe(1);
    expect(() => applyGlobalAction(state, 'allocate-stat', { stat: 'charisma' })).toThrow(
      'Choose a valid stat to improve.',
    );
  });

  it('unlocks, improves and equips class-gated skills with skill points', () => {
    const state = createGameState();
    startReadyGame(state);
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: 'mana-wellspring' })).toThrow(
      'Requires the Arcanist class.',
    );
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: 'iron-logistics' })).toThrow(
      'Requires level 2.',
    );

    state.player.classId = 'arcanist';
    state.player.level = 5;
    state.player.skillPoints = 5;
    applyGlobalAction(state, 'unlock-skill', { skillId: 'mana-wellspring' });
    expect(state.player.skills['mana-wellspring']).toBe(1);
    applyGlobalAction(state, 'upgrade-skill', { skillId: 'mana-wellspring' });
    expect(state.player.skills['mana-wellspring']).toBe(2);
    expect(state.player.skillPoints).toBe(3);
    expect(() => applyGlobalAction(state, 'upgrade-skill', { skillId: 'mana-wellspring' })).toThrow(
      'This skill already reached its maximum rank.',
    );

    applyGlobalAction(state, 'unlock-skill', { skillId: 'arcane-breadth' });
    applyGlobalAction(state, 'unlock-skill', { skillId: 'shadow-resonance' });
    applyGlobalAction(state, 'unlock-skill', { skillId: 'iron-logistics' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'mana-wellspring' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'arcane-breadth' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'shadow-resonance' });
    expect(state.player.equippedSkillIds).toHaveLength(3);
    expect(() => applyGlobalAction(state, 'equip-skill', { skillId: 'iron-logistics' })).toThrow(
      'Equip no more than 3 skills.',
    );

    applyGlobalAction(state, 'unequip-skill', { skillId: 'arcane-breadth' });
    expect(state.player.equippedSkillIds).toEqual(['mana-wellspring', 'shadow-resonance']);
    applyGlobalAction(state, 'equip-skill', { skillId: 'arcane-breadth' });
    expect(() => applyGlobalAction(state, 'equip-skill', { skillId: 'stern-command' })).toThrow(
      'Only unlocked skills can be equipped.',
    );
  });

  it('applies equipped skill effects and stat bonuses after the night raid', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.classId = 'tactician';
    state.player.level = 3;
    state.player.skillPoints = 3;
    applyGlobalAction(state, 'unlock-skill', { skillId: 'deep-focus' });
    applyGlobalAction(state, 'upgrade-skill', { skillId: 'deep-focus' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'deep-focus' });

    resolveEndDay(state);
    finishActiveRaid(state);
    expect(state.player.energy).toBe(4);

    const captureState = createGameState();
    startReadyGame(captureState);
    captureState.player.level = 2;
    captureState.player.stats.cunning = 4;
    captureState.player.skillPoints = 3;
    applyGlobalAction(captureState, 'unlock-skill', { skillId: 'hunters-instinct' });
    applyGlobalAction(captureState, 'upgrade-skill', { skillId: 'hunters-instinct' });
    applyGlobalAction(captureState, 'upgrade-skill', { skillId: 'hunters-instinct' });
    applyGlobalAction(captureState, 'equip-skill', { skillId: 'hunters-instinct' });
    resolveEndDay(captureState);
    captureState.activeRaid!.raid.raider.hp = 0;
    applyGlobalAction(captureState, 'advance-raid');
    applyGlobalAction(captureState, 'resolve-capture', { choice: 'enslave' });
    expect(captureState.activeRaid!.defeatedRaiders[0]?.experienceReward).toBe(40);
  });

  it('sets and validates the hero portrait', () => {
    const state = createGameState();
    startReadyGame(state);
    applyGlobalAction(state, 'set-portrait', { portraitId: 'knight' });
    expect(state.player.portraitId).toBe('knight');
    expect(dungeonDto(state).hero?.portrait).toEqual({
      id: 'knight',
      url: '/images/classes/knight/average/0.webp',
    });
    expect(() => applyGlobalAction(state, 'set-portrait', { portraitId: 'unknown' })).toThrow(
      'Choose a valid portrait.',
    );
  });

  it('improves learned spells with gold up to their maximum rank', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 2;
    applyGlobalAction(state, 'open-town');
    const emporium = requireValue(townDto(state).locations.find(
      (location) => location.id === 'arcane-emporium',
    ));
    applyGlobalAction(state, emporium.action.id, emporium.action.payload);
    const offer = requireValue(townLocationDto(state).offers?.find(
      (item) => item.id === 'siren-call',
    ));
    applyGlobalAction(state, offer.action.id, offer.action.payload);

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

  it('extends prepared spell slots with the arcane-breadth skill', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.classId = 'arcanist';
    state.player.level = 4;
    state.player.skillPoints = 1;
    state.knownSpellIds = new Set([
      'ember-bolt',
      'mending-light',
      'siren-call',
      'binding-word',
      'war-chant',
      'frailty',
    ]);
    applyGlobalAction(state, 'unlock-skill', { skillId: 'arcane-breadth' });
    applyGlobalAction(state, 'equip-skill', { skillId: 'arcane-breadth' });
    enterPlayerQuarters(state);

    for (const spellId of ['siren-call', 'binding-word', 'war-chant']) {
      const entry = requireValue(
        amenityDetailDto(state).spellbook?.find((spell) => spell.id === spellId),
      );
      applyGlobalAction(state, entry.action.id, entry.action.payload);
    }
    expect(state.preparedSpellIds.size).toBe(5);
    const frailty = requireValue(
      amenityDetailDto(state).spellbook?.find((spell) => spell.id === 'frailty'),
    );
    expect(frailty.action.enabled).toBe(false);
    expect(frailty.action.disabledReason).toBe('Prepare no more than 5 spells.');
  });

  it('keeps character progression through a save round trip', () => {
    const state = createGameState();
    startReadyGame(state);
    state.player.level = 5;
    state.player.stats = { might: 4, cunning: 3, arcane: 5 };
    state.player.statPoints = 2;
    state.player.skillPoints = 1;
    state.player.skills = { 'iron-logistics': 2 };
    state.player.equippedSkillIds = ['iron-logistics'];
    state.player.portraitId = 'knight';
    state.player.spellRanks = { 'ember-bolt': 2 };

    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.player).toMatchObject({
      level: 5,
      statPoints: 2,
      skillPoints: 1,
      skills: { 'iron-logistics': 2 },
      equippedSkillIds: ['iron-logistics'],
      portraitId: 'knight',
      spellRanks: { 'ember-bolt': 2 },
    });
    expect(restored.player.stats).toEqual({ might: 4, cunning: 3, arcane: 5 });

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
    expect(migrated.player.stats).toEqual({ might: 2, cunning: 2, arcane: 2 });
    expect(migrated.player.statPoints).toBe(0);
    expect(migrated.player.skillPoints).toBe(0);
    expect(migrated.player.skills).toEqual({});
    expect(migrated.player.equippedSkillIds).toEqual([]);
    expect(migrated.player.portraitId).toBeNull();
    expect(migrated.player.spellRanks).toEqual({});
  });
});

describe('raider and slave character sheets', () => {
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
    expect(captured.level).toBeGreaterThanOrEqual(2);
    expect(captured.physicalTraits.length).toBeGreaterThanOrEqual(1);
    expect(captured.kinks.length).toBeGreaterThanOrEqual(1);
    expect(captured.turnOffs.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(captured.stats).length).toBe(6);
    expect(captured.experienceToNextLevel).toBe(captured.level * 100);
    expect(captured.scenes).toHaveLength(7);
    expect(captured.scenes.every((scene) => scene.action.id === 'hold-scene')).toBe(true);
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
    applyGlobalAction(state, 'end-battle-turn');
  }
  throw new Error('Battle did not resolve within the test turn bound.');
}

describe('turn-based invasion battles', () => {
  it('exposes the battle in the raid view, supports troop commands and turn resolution', () => {
    const state = createGameState();
    startReadyGame(state);
    const { raidId } = resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'end-battle-turn');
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

  it('captures a raider through lust during a battle and keeps her sheet on enslavement', () => {
    const state = createGameState();
    startReadyGame(state);
    applyRoomAction(state, 'floor-3', 'place-monster', { occupantId: 'spider' });
    resolveEndDay(state);
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');
    resolveEncounter(state);
    applyGlobalAction(state, 'advance-raid');

    const seducer = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'monster'),
    );
    seducer.combatStyle = 'lust';
    seducer.lustAttack = 40;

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
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');

    const monster = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'monster'),
    );
    monster.combatStyle = 'lust';
    monster.lustAttack = 40;

    resolveEncounter(state);
    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    expect(state.activeRaid?.raid.captureCause).toBe('lust');

    let dto = dungeonDto(state);
    const dominationActions = dto.actions.filter((action) => action.id === 'perform-domination');
    expect(dominationActions.map((action) => action.payload?.act)).toEqual([
      'anal',
      'vaginal',
      'oral',
      'breast',
    ]);

    applyGlobalAction(state, 'perform-domination', { act: 'oral' });
    dto = dungeonDto(state);
    expect(dto.capturePending?.domination).not.toBeNull();
    expect(dto.capturePending?.domination?.tag).toBe('oral');
    expect(dto.capturePending?.domination?.acts.length).toBeGreaterThan(0);
    expect(dto.capturePending?.domination?.acts[0]?.asset).toContain('/oral/');
    expect(dto.capturePending?.image).toContain('/broken/');
    expect(
      state.activeRaid?.world.events.some((event) => event.type === 'MASTER_DOMINATION'),
    ).toBe(true);
    expect(
      dto.actions.some((action) => action.id === 'perform-domination'),
    ).toBe(false);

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
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');

    const firstBattle = requireValue(state.activeRaid?.raid.battle);
    const monsterActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'monster'));
    monsterActor.hp = 20;
    const raiderActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'raider'));
    raiderActor.hp = 1;
    applyGlobalAction(state, 'end-battle-turn');

    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    const occupant = requireValue(
      state.dungeon.rooms
        .get('floor-2')
        ?.occupants.find((item) => item.kind === 'monster'),
    );
    expect(occupant.kind === 'monster' && occupant.hp).toBe(20 - raiderActor.attack);

    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    expect(state.activeRaid?.complete).toBe(false);
    expect(state.activeRaid?.raiderIndex).toBe(1);

    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');
    const secondBattle = requireValue(state.activeRaid?.raid.battle);
    const secondMonster = requireValue(
      secondBattle.actors.find((actor) => actor.kind === 'monster'),
    );
    expect(secondMonster.hp).toBe(20 - raiderActor.attack);
    expect(secondMonster.maxHp).toBe(45);

    secondMonster.hp = 0;
    applyGlobalAction(state, 'end-battle-turn');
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
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');

    const firstBattle = requireValue(state.activeRaid?.raid.battle);
    const ally = requireValue(firstBattle.actors.find((actor) => actor.kind === 'ally'));
    expect(ally.id).toBe('slave-1');
    expect(ally.maxHp).toBe(68);
    expect(firstBattle.actors.some((actor) => actor.id === 'slave-2')).toBe(false);

    ally.hp = 5;
    const raiderActor = requireValue(firstBattle.actors.find((actor) => actor.kind === 'raider'));
    raiderActor.hp = 1;
    applyGlobalAction(state, 'end-battle-turn');
    expect(state.dungeon.slaves.get('slave-1')?.raidHp).toBe(5);
    expect(state.activeRaid?.pendingCapture).not.toBeNull();

    applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'end-battle-turn');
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
    applyGlobalAction(state, 'end-battle-turn');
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
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');

    const downed = requireValue(
      state.activeRaid?.raid.battle?.actors.find((actor) => actor.kind === 'raider'),
    );
    downed.hp = 1;
    applyGlobalAction(state, 'end-battle-turn');

    expect(state.activeRaid?.pendingCapture).not.toBeNull();
    expect(
      dungeonDto(state).actions.some((action) => action.payload?.choice === 'resurrect'),
    ).toBe(true);

    applyGlobalAction(state, 'resolve-capture', { choice: 'resurrect' });
    expect(state.activeRaid?.allies).toHaveLength(1);

    applyGlobalAction(state, 'advance-raid');
    applyGlobalAction(state, 'end-battle-turn');
    applyGlobalAction(state, 'advance-raid');
    expect(
      state.activeRaid?.raid.battle?.actors.some((actor) => actor.kind === 'ally'),
    ).toBe(true);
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
    applyGlobalAction(state, 'allocate-stat', { stat: 'might' });
    applyGlobalAction(state, 'allocate-stat', { stat: 'cunning' });
    state.dungeon.gold += 10_000n;
    applyGlobalAction(state, 'upgrade-research');

    const restored = restoreSave(state, exportSave(state));

    expect(restored.player.stats.might).toBe(3);
    expect(restored.player.stats.cunning).toBe(3);
    expect(restored.player.statPoints).toBe(1);
    expect(restored.researchLevel).toBe(1);
    expect(
      sumLedger(restored.dungeon.ledger.filter((entry) => entry.reason === 'research:1')),
    ).toBe(-1500n);
  });

  it('rejects saves with an unsupported version', () => {
    const state = createGameState();
    startReadyGame(state);
    const future = JSON.parse(exportSave(state)) as Record<string, unknown>;
    future.version = 2;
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
  });

  it('spends the threat budget to field stronger raiders', () => {
    const state = seededRaidState(12, 0);
    resolveEndDay(state);
    const baseLevel = state.activeRaid!.raiderLevel;

    const stronger = seededRaidState(12, 2);
    resolveEndDay(stronger);

    expect(baseLevel).toBeGreaterThanOrEqual(6);
    expect(stronger.activeRaid!.raiderLevel).toBeGreaterThan(baseLevel);
  });

  it('plans raiders of different levels across one invasion', () => {
    const state = seededRaidState(12, 2);
    resolveEndDay(state);

    const levels = state.activeRaid!.raiderLevels;
    expect(state.activeRaid!.raiderCount).toBe(3);
    expect(new Set(levels).size).toBeGreaterThan(1);
    for (const bonus of levels) {
      expect(bonus).toBeGreaterThanOrEqual(0);
    }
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
