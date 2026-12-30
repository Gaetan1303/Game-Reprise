import { createWorldProgress } from '../../../../../packages/domain/src/worldProgress.js';
import { newSoul } from '../soul/architecture.js';
import { type Room, type Slave, type Character, createDungeon } from '../../../../../packages/domain/src/models.js';
import { createCityState } from '../../../../../packages/domain/src/city.js';
import type { GameState, RoomSlot, DungeonFloorSlot, GameServices } from './types.js';
import {
  SLAVE_ROOM_NAMES,
  SLAVE_ROOM_COSTS,
  FLOOR_SLOT_DEFINITIONS,
  TUTORIAL_START_GOLD,
  AMENITY_DEFINITIONS,
} from './definitions.js';
import { createOccupantPolicies } from '../../../../../packages/domain/src/occupants.js';
import { traps, monsters, BUILDING_DEFINITIONS, defaultSinState } from '../../../../../packages/content/src/index.js';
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
import { catalogCharacters } from '../systems/characterCatalog.js';
import { createEquipmentState } from '../../../../../packages/domain/src/equipment.js';
import { equipment } from '../../../../../packages/content/src/equipment.js';
import { createDomainInventory } from '../../../../../packages/domain/src/crafting.js';
import { addMaterials } from '../systems/materials.js';
import { createEmptyNarrativeRuntimeState } from '../narrative/state.js';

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

export function createGameState(prologueV04 = false): GameState {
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
    built: slot.builtAtStart && (!prologueV04 || slot.id !== 'floor-3'),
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
  if (prologueV04) {
    const room = roomEntities.find(item => item.id === 'floor-1')!;
    const trap = traps.find(item => item.id === 'snare')!;
    room.kind = 'trap_room';
    room.occupants.push({ kind: 'trap', id: 'ancient-snare', trapId: trap.id, armed: false, damage: 6, trigger: trap.trigger, delayTicks: trap.delayTicks, cooldownTicks: trap.cooldownTicks, cooldownUntilTick: 0, effect: trap.effect, magnitude: trap.magnitude, durationTicks: trap.durationTicks, lastTriggeredRaiderId: null });
  }
  const slaves: Slave[] = [
    {
      id: 'slave-1',
      dungeonId,
      roomId: null,
      name: 'Mira',
      characterId: 'unique-mira',
      charm: 62,
      obedience: 71,
      corruption: 18,
      fatigue: 24,
      job: 'idle',
      assignedAt: null,
      stats: { might: 5, agility: 6, wits: 7, will: 6, charm: 8, presence: 7 },
      portrait: '/images/classes/dancer/0/calm/0_00001_.webp',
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
      characterId: 'unique-sera',
      charm: 48,
      obedience: 64,
      corruption: 12,
      fatigue: 5,
      job: 'idle',
      assignedAt: null,
      stats: { might: 4, agility: 5, wits: 8, will: 7, charm: 6, presence: 5 },
      portrait: '/images/classes/priestess/0/calm/0_00001_.webp',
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
  const characters: Character[] = [
    {
      id: 'unique-mira',
      type: 'unique',
      essential: false,
      adult: true,
      identity: {
        name: 'Mira',
        portrait: '/images/classes/dancer/0/calm/0_00001_.webp',
        appearance: { portrait: '/images/classes/dancer/0/calm/0_00001_.webp', traits: ['velvet-voice', 'lithe-frame'] },
      },
      factionId: null,
      affiliations: [],
      personality: {
        temperament: 'expressive',
        traits: ['playful', 'observant'],
        qualities: ['charismatic'],
        flaws: ['impulsive'],
        fears: ['losing her freedom'],
        ambitions: ['choose her own patron'],
      },
      beliefs: { politics: ['values personal freedom'], factions: {}, player: 'cautiously curious', freedom: 'high', values: ['autonomy', 'art'] },
      preferences: { liked: ['praise', 'teasing'], disliked: ['humiliation'], social: ['warm and expressive'], relationships: ['consent and trust'], intimate: true },
      relationships: [],
      status: 'resident',
      history: [{ id: 'mira-arrival', day: 1, type: 'encounter', description: 'Known resident of the dungeon.' }],
    },
    {
      id: 'unique-sera',
      type: 'unique',
      essential: false,
      adult: true,
      identity: {
        name: 'Sera',
        portrait: '/images/classes/priestess/0/calm/0_00001_.webp',
        appearance: { portrait: '/images/classes/priestess/0/calm/0_00001_.webp', traits: ['alabaster-skin'] },
      },
      factionId: null,
      affiliations: [],
      personality: {
        temperament: 'measured',
        traits: ['devout', 'empathetic'],
        qualities: ['patient'],
        flaws: ['guilt-prone'],
        fears: ['forced to abandon her vows'],
        ambitions: ['preserve life'],
      },
      beliefs: { politics: ['faith must remain voluntary'], factions: {}, player: 'guarded', freedom: 'high', values: ['mercy', 'vows'] },
      preferences: { liked: ['ritual'], disliked: ['filth'], social: ['private and thoughtful'], relationships: ['mutual respect'], intimate: true },
      relationships: [],
      status: 'resident',
      history: [{ id: 'sera-arrival', day: 1, type: 'encounter', description: 'Known resident of the dungeon.' }],
    },
  ];
  const dungeon = createDungeon(dungeonId, 'Helliyard', prologueV04 ? TUTORIAL_START_GOLD : 1_000n, roomEntities, prologueV04 ? [] : slaves, [
    ...(prologueV04 ? [] : characters),
    ...catalogCharacters(1),
  ]);
  // Stock de départ : de quoi construire l'atelier et amorcer la boucle de craft.
  // (crédité en matériaux nommés une fois la réserve du domaine créée, plus bas)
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

  const state: GameState = {
    dungeon,
    player: {
      name: prologueV04 ? 'Inconnu' : 'Loki',
      originId: null,
      heritageBonusOrigin: null,
      appearance: { hair: 'white', eyes: 'violet', complexion: 'pale', style: 'marches', scarVisible: true },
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
      equipmentState: createEquipmentState(equipment.map((item) => item.id)),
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
    preparedSpellIds: new Set(['ember-bolt', 'mending-light', 'spank']),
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
    materialCursor: 0,
    domainInventory: createDomainInventory(dungeonId),
    craftingHistory: [],
    layoutEditing: false,
    activeView: 'starter-setup',
    activeTownLocationId: null,
    surface: createWorldProgress(),
    activeAmenityId: null,
    setupComplete: false,
    onboardingStage: 'main-menu',
    storyFlags: prologueV04 ? { PROLOGUE_V04: true, V04_EXTENDED_DEFENSES: true } : {},
    storyClues: 0,
    narrativeStepId: null,
    narrative: createEmptyNarrativeRuntimeState(),
    activeRaid: null,
    urbanCompanionId: null,
    urbanRegistry: { version: 1, resolutions: [], contracts: [], credits: [] },
    urbanBattle: null,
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
  // Stock de départ crédité en matériaux nommés de la réserve du domaine.
  addMaterials(state, 20);
  return state;
}
