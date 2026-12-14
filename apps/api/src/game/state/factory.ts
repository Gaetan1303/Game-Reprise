import { newSoul } from '../soul/architecture.js';
import { type Room, type Slave, createDungeon } from '../../../../../packages/domain/src/models.js';
import { createCityState } from '../../../../../packages/domain/src/city.js';
import type { GameState, RoomSlot, DungeonFloorSlot, GameServices } from './types.js';
import {
  SLAVE_ROOM_NAMES,
  SLAVE_ROOM_COSTS,
  FLOOR_SLOT_DEFINITIONS,
  AMENITY_DEFINITIONS,
} from './definitions.js';
import { createOccupantPolicies } from '../../../../../packages/domain/src/occupants.js';
import { monsters, BUILDING_DEFINITIONS, defaultSinState } from '../../../../../packages/content/src/index.js';
import {
  RoomPlacementService,
  LedgerService,
  SlaveAssignmentService,
  SlaveJobService,
  TrainingService,
  UpgradeService,
  DayEconomyService,
  IncomeCalculator,
  UpkeepService,
} from '../../../../../packages/domain/src/services.js';
import {
  defaultPrimaryStats,
  defaultAffinities,
  PRIMARY_STAT_CREATION_POINTS,
} from '../../../../../packages/domain/src/stats.js';

export function createRoom(id: string, title: string, dungeonId: string, kind: Room['kind'], mediaId: string): Room {
  return {
    id,
    dungeonId,
    kind,
    title,
    tier: 1,
    occupants: [],
    mediaId,
    x: 0,
    y: 0,
  };
}

export function createGameState(): GameState {
  const dungeonId = 'demo';
  const slaveRooms: RoomSlot[] = SLAVE_ROOM_NAMES.map((title, index) => ({
    id: `cell-${index + 1}`,
    title,
    roomId: `cell-${index + 1}`,
    built: index === 0,
    cost: SLAVE_ROOM_COSTS[index]!,
  }));
  const floorSlots: DungeonFloorSlot[] = FLOOR_SLOT_DEFINITIONS.map((slot) => ({
    id: slot.id,
    title: slot.title,
    roomId: slot.id,
    built: slot.builtAtStart,
    cost: slot.cost,
    requiredRank: slot.requiredRank,
  }));
  const floorRoomIds = floorSlots.filter((slot) => slot.built).map((slot) => slot.roomId);
  const roomEntities = [
    createRoom('cell-1', 'Room One', dungeonId, 'slave_room', '/images/rooms/empty_cell.webp'),
    ...floorSlots.filter((slot) => slot.built).map((slot) =>
      createRoom(
        slot.roomId,
        slot.title,
        dungeonId,
        'standard',
        '/images/rooms/empty_room.webp',
      ),
    ),
  ];
  const slaves: Slave[] = [
    {
      id: 'slave-1',
      dungeonId,
      roomId: null,
      name: 'Mira',
      charm: 62,
      obedience: 71,
      corruption: 18,
      fatigue: 24,
      job: 'idle',
      assignedAt: null,
      stats: { might: 5, agility: 6, wits: 7, will: 6, charm: 8, presence: 7 },
      portrait: '/images/classes/dancer/calm/0_00001_.png',
      archetypeId: 'performer',
      level: 2,
      experience: 40,
      trainingPoints: 1,
      physicalTraits: ['velvet-voice', 'lithe-frame'],
      kinks: ['praise', 'teasing'],
      turnOffs: ['humiliation'],
      skills: { 'erotic-dance': 1 },
    },
    {
      id: 'slave-2',
      dungeonId,
      roomId: null,
      name: 'Sera',
      charm: 48,
      obedience: 64,
      corruption: 12,
      fatigue: 5,
      job: 'idle',
      assignedAt: null,
      stats: { might: 4, agility: 5, wits: 8, will: 7, charm: 6, presence: 5 },
      portrait: '/images/classes/priestess/calm/0_00001_.png',
      archetypeId: 'devout',
      level: 1,
      experience: 0,
      trainingPoints: 0,
      physicalTraits: ['alabaster-skin'],
      kinks: ['ritual'],
      turnOffs: ['filth'],
      skills: { 'soothing-touch': 1 },
    },
  ];
  const dungeon = createDungeon(dungeonId, 'Helliyard', 1_000n, roomEntities, slaves);
  // Stock de départ : de quoi construire l'atelier et amorcer la boucle de craft.
  dungeon.materials = 20;
  for (const room of dungeon.rooms.values()) {
    dungeon.upgrades.set(`room:${room.id}`, room.tier);
  }

  let sequence = 0;
  let clock = 0;
  const ids = { next: () => `event-${sequence++}` };
  const time = { now: () => clock };
  const policies = createOccupantPolicies(
    new Map(monsters.map((monster) => [monster.id, monster.behavior])),
  );
  const services: GameServices = {
    policies,
    placement: new RoomPlacementService(policies),
    ledger: new LedgerService(ids, time),
    assignment: new SlaveAssignmentService(policies, time),
    jobs: new SlaveJobService(),
    training: new TrainingService(new LedgerService(ids, time)),
    upgrade: new UpgradeService(new LedgerService(ids, time)),
    economy: new DayEconomyService(
      new IncomeCalculator(),
      new UpkeepService(),
      new LedgerService(ids, time),
    ),
  };

  return {
    dungeon,
    player: {
      name: 'Loki',
      soul: newSoul(),
      sin: defaultSinState(),
      level: 1,
      experience: 0,
      le: 1,
      energy: 1,
      mana: 3,
      stats: defaultPrimaryStats(),
      affinities: defaultAffinities(),
      statPoints: PRIMARY_STAT_CREATION_POINTS,
      skillPoints: 0,
      skills: {},
      equippedSkillIds: [],
      equippedEquipmentId: null,
      portraitId: null,
      customPortraitUrl: null,
      spellRanks: {},
    },
    day: 1,
    reputationGoal: 200,
    threat: 0,
    researchLevel: 0,
    searchHeat: 0,
    rank: 1,
    difficulty: 'normal',
    dayEvent: null,
    knownSpellIds: new Set(['ember-bolt', 'mending-light', 'spank']),
    preparedSpellIds: new Set(['ember-bolt', 'mending-light']),
    slaveRooms,
    floorSlots,
    floorRoomIds,
    builtAmenities: new Set(
      AMENITY_DEFINITIONS.filter(
        (amenity) => 'builtAtStart' in amenity && amenity.builtAtStart,
      ).map((amenity) => amenity.id),
    ),
    buildings: new Map(BUILDING_DEFINITIONS.map((building) => [building.id, 0])),
    itemStock: {},
    layoutEditing: false,
    activeView: 'starter-setup',
    activeTownLocationId: null,
    activeAmenityId: null,
    setupComplete: false,
    storyFlags: {},
    storyClues: 0,
    narrativeStepId: null,
    activeRaid: null,
    pendingDemon: null,
    marketStock: [
      {
        id: 'market-slave-1',
        name: 'Nina',
        price: 400n,
        charm: 55,
        obedience: 60,
        corruption: 8,
        fatigue: 0,
      },
      {
        id: 'market-slave-2',
        name: 'Luna',
        price: 600n,
        charm: 72,
        obedience: 45,
        corruption: 16,
        fatigue: 10,
      },
    ],
    raidEvents: new Map(),
    raidReports: new Map(),
    city: createCityState(1),
    encyclopedia: {
      levels: {},
      firstSeenDay: {},
      visitedTownLocations: [],
      recent: [],
    },
    services,
    nextId: ids.next,
    idSequence: () => sequence,
    clockTick: () => clock,
    now: time.now,
    advanceClock: () => {
      clock += 1;
    },
    restoreCounters: (nextSequence, nextTick) => {
      sequence = nextSequence;
      clock = nextTick;
    },
  };
}
