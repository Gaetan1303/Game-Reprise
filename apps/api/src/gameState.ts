import {
  archetypes,
  characterExperienceToNextLevel,
  characterScenes,
  characterSkillFor,
  characterSkills,
  CHARACTER_STAT_EFFECTS,
  characterStatCombatBonuses,
  characterStats,
  dayEvents,
  describeEffects,
  equipment,
  equipmentById,
  MAX_CHARACTER_LEVEL,
  monsters,
  physicalTraits,
  portraitById,
  portraits,
  preferences,
  raiderProfiles,
  raiderSheetFor,
  rooms as roomDefinitions,
  sceneReactionFor,
  scenes,
  skills,
  skillById,
  spells,
  traps,
  items,
  itemFor,
  describeItemEffects,
  MAX_CHARACTER_STAT,
  MAX_SLAVE_EQUIPPED,
  BUILDING_DEFINITIONS,
  CRAFT_RECIPES,
  MAX_BUILDING_LEVEL,
  buildingFor,
  craftRecipeFor,
  PROLOGUE_FIRST_STEP,
  PROLOGUE_STEPS,
  resolveEffectValue,
  type CharacterEffectKey,
  type CharacterStatId,
  type DayEventDef,
  type ItemEffects,
  type MonsterDef,
  type NarrativeStep,
  type PreferenceDef,
  type RaiderSheetDef,
  type TrapDef,
} from '../../../packages/content/src/index.js';
import { Lust } from '../../../packages/lust/src/index.js';
import { resolveMedia } from '../../../packages/content/src/imageResolver.js';
import type {
  AmenityDetailDto,
  AmenityDto,
  BattleActorDto,
  BattleDto,
  DungeonAction,
  DominationSceneDto,
  GameView,
  HeroClassId,
  HeroSkillDto,
  RoomAction,
  RoomActionId,
  RoomDto,
  RaidDefeatedRaiderDto,
  RaidReportDto,
  RaidViewDto,
  SlaveDto,
  TownDto,
  TownLocationDetailDto,
  TownOfferDto,
} from '../../../packages/contracts/src/rooms.js';
import {
  createDungeon,
  type Dungeon,
  type Occupant,
  type RaidActor,
  type Room,
  type Slave,
  type SlaveJob,
} from '../../../packages/domain/src/models.js';
import {
  AFFINITY_IDS,
  PRIMARY_STAT_CREATION_MAX,
  PRIMARY_STAT_CREATION_POINTS,
  PRIMARY_STAT_DEFINITIONS,
  PRIMARY_STAT_IDS,
  PRIMARY_STAT_BASE,
  defaultAffinities,
  defaultPrimaryStats,
  normalizeAffinities,
  normalizePrimaryStats,
  type Affinities,
  type PrimaryStatId,
  type PrimaryStats,
} from '../../../packages/domain/src/stats.js';
import {
  MAX_RAIDER_GROUP_SIZE,
  invasionThreatBudget,
  maxRaiderLevel,
  validRaiderComposition,
} from '../../../packages/domain/src/invasion.js';
import { createOccupantPolicies } from '../../../packages/domain/src/occupants.js';
import {
  DayEconomyService,
  IncomeCalculator,
  LedgerService,
  RoomPlacementService,
  SlaveAssignmentService,
  SlaveJobService,
  TrainingService,
  UpgradeService,
  UpkeepService,
} from '../../../packages/domain/src/services.js';
import { RaidSim, createRaidState, SeededRandom, World } from '../../../packages/sim/src/index.js';
import type { DomainEvent } from '../../../packages/sim/src/world.js';
import type { DemonAlly, RaidState } from '../../../packages/sim/src/raidSim.js';
import {
  Domination,
  ACT_LABELS,
  raiderStageAsset,
  type DominationTag,
} from '../../../packages/lust/src/domination.js';

const SLAVE_ROOM_COSTS = [0n, 200n, 400n, 400n, 600n, 600n, 800n, 800n, 1_000n, 1_000n] as const;
const RAIDER_IMAGE = '/images/descendant/mission/raider.webp';
const DEFEAT_IMAGE = '/images/misc/defeat.webp';
export const MAX_PLAYER_LEVEL = 20;
export const MAX_PREPARED_SPELLS = 4;
export const MAX_EQUIPPED_SKILLS = 3;
export const MAX_SPELL_RANK = 3;
export const BASE_STAT_VALUE = PRIMARY_STAT_BASE;
export const STAT_POINTS_PER_LEVEL = 2;
export const SKILL_POINTS_PER_LEVEL = 1;
const SPELL_UPGRADE_COST = 250n;
const SPELL_RANK_MAGNITUDE_BONUS_PERCENT = 25;
const SHADOW_STRIKE_BASE_DAMAGE = 16;
const MIGHT_SHADOW_STRIKE_BONUS = 2;
const CUNNING_CAPTURE_EXPERIENCE_BONUS_PERCENT = 2;
const ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT = 3;
const MAX_UPKEEP_DISCOUNT_PERCENT = 80;
const MONSTER_TRAINING_COST = 250n;
const SLAVE_CARE_COST = 150n;
const MAX_MONSTER_LEVEL = 5;
const MONSTER_EXPERIENCE_PER_TRAINING = 50;
const MONSTER_EXPERIENCE_TO_LEVEL = 100;
const TRAINING_POINTS_PER_LEVEL = 1;
const SLAVE_SKILL_TRAIN_COST = 150n;
const SCENE_FATIGUE_COST = 8;
const SCENE_CHARM_BASE = 4;
const SCENE_OBEDIENCE_BASE = 2;
const SCENE_CORRUPTION_BASE = 3;
const SCENE_EXPERIENCE = 15;
const SCENE_MAX_FATIGUE = 100;
interface HeroClassDef {
  id: HeroClassId;
  title: string;
  passiveTitle: string;
  passiveDescription: string;
  upkeepDiscountPercent: number;
  manaPerNight: number;
  captureExperienceBonusPercent: number;
  spellMagnitudePercent: number;
  shadowStrikeDamagePercent: number;
  equipmentEffectivenessPercent: number;
}

const HERO_CLASSES: readonly HeroClassDef[] = [
  {
    id: 'warden',
    title: 'Warden',
    passiveTitle: 'Steady Steward',
    passiveDescription: 'Daily upkeep is reduced by 15%; Shadow Strike deals 10% more damage.',
    upkeepDiscountPercent: 15,
    manaPerNight: 0,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 10,
    equipmentEffectivenessPercent: 0,
  },
  {
    id: 'arcanist',
    title: 'Arcanist',
    passiveTitle: 'Arcane Reserves',
    passiveDescription: 'Restore 1 additional Mana each night; spells are 15% stronger.',
    upkeepDiscountPercent: 0,
    manaPerNight: 1,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 15,
    shadowStrikeDamagePercent: 0,
    equipmentEffectivenessPercent: 0,
  },
  {
    id: 'tactician',
    title: 'Tactician',
    passiveTitle: 'Veteran’s Insight',
    passiveDescription: 'Gain 50% more capture experience; equipment bonuses are 20% stronger.',
    upkeepDiscountPercent: 0,
    manaPerNight: 0,
    captureExperienceBonusPercent: 50,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 0,
    equipmentEffectivenessPercent: 20,
  },
];
const FLOOR_SLOT_DEFINITIONS = [
  { id: 'floor-1', title: 'Floor One', cost: 0n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-2', title: 'Floor Two', cost: 0n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-3', title: 'Floor Three', cost: 500n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-4', title: 'Floor Four', cost: 1_000n, requiredRank: 2, builtAtStart: false },
  { id: 'floor-5', title: 'Floor Five', cost: 1_500n, requiredRank: 2, builtAtStart: false },
  { id: 'floor-6', title: 'Floor Six', cost: 2_000n, requiredRank: 2, builtAtStart: false },
] as const;
const SLAVE_ROOM_NAMES = [
  'Room One',
  'Room Two',
  'Room Three',
  'Room Four',
  'Room Five',
  'Room Six',
  'Room Seven',
  'Room Eight',
  'Room Nine',
  'Room Ten',
] as const;
const AMENITY_DEFINITIONS = [
  {
    id: 'player-quarters',
    title: "Loki's Quarters",
    description: 'View your history, inventory, blessings, spellbook and missions.',
    image: '/images/rooms/study.webp',
    builtAtStart: true,
  },
  {
    id: 'ahris-quarters',
    title: "Ahri's Quarters",
    description: 'Visit Ahri in her private quarters.',
    image: '/images/rooms/ahris_quarters.webp',
    builtAtStart: true,
  },
  {
    id: 'training-hall',
    title: 'Training Hall',
    description: 'Unlock additional training options for your slaves.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 500n,
  },
  {
    id: 'enchanting-chamber',
    title: 'Enchanting Chamber',
    description: 'Spend Gold on enchantments and upgrades for the dungeon.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 1_000n,
  },
  {
    id: 'onsen',
    title: 'Onsen',
    description: 'A restorative bath that improves daily slave recovery.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 750n,
    locked: true,
  },
  {
    id: 'armory',
    title: 'Armory',
    description: 'Manage equipment for the dungeon.',
    image: '/images/rooms/unbuilt_other.webp',
    locked: true,
  },
  {
    id: 'monument',
    title: 'Monument',
    description: 'Choose a monument with a lasting dungeon effect.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 10_000n,
  },
  {
    id: 'shrine',
    title: 'Shrine',
    description: 'Unlock communication with the Goddess and her tasks.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 5_000n,
  },
] as const;
const TRAP_COSTS: Record<string, bigint> = {
  snare: 100n,
  'dart-wall': 300n,
  'crotch-bridge': 200n,
  dart: 400n,
  'fire-rune': 600n,
};
const MONSTER_COSTS: Record<string, bigint> = {
  'goblin-guard': 250n,
  'stone-sentinel': 600n,
  slime: 300n,
  wizard: 500n,
  spider: 800n,
  'tentacle-horror': 900n,
  incubus: 1_200n,
};
const SPELL_COSTS: Record<string, bigint> = {
  'siren-call': 350n,
  spank: 450n,
  'binding-word': 400n,
  'war-chant': 450n,
  frailty: 500n,
  'lust-siphon': 650n,
  jolt: 400n,
  hypnosis: 500n,
  shatter: 600n,
};

function spellDescription(spell: (typeof spells)[number]): string {
  const base = `${spell.effect} · ${spell.manaCost} Mana · ${spell.cooldownTicks}-tick cooldown`;
  return spell.manaSteal === undefined
    ? base
    : `${base} · steals up to ${spell.manaSteal} raider Mana`;
}
const MANA_PHIAL_COST = 120n;
const SLAVE_JOB_LABELS: Record<SlaveJob, string> = {
  idle: 'Rest',
  courtesan: 'Courtesan',
  caretaker: 'Caretaker',
  maintenance: 'Maintenance',
};
const SLAVE_JOBS: readonly SlaveJob[] = ['idle', 'courtesan', 'caretaker', 'maintenance'];

/** Tâches quotidiennes, chacune liée à un métier. Résolues à la fin de journée. */
interface SlaveTaskDef {
  id: string;
  title: string;
  description: string;
}

const SLAVE_TASKS: Readonly<Record<SlaveJob, readonly SlaveTaskDef[]>> = Object.freeze({
  idle: [
    {
      id: 'rest',
      title: 'Rest',
      description: 'Recover extra fatigue and let her lust cool down.',
    },
  ],
  courtesan: [
    {
      id: 'entertain-guests',
      title: 'Entertain Guests',
      description: 'Earn gold from her charm; raises her lust and experience.',
    },
  ],
  caretaker: [
    {
      id: 'tend-creatures',
      title: 'Tend Creatures',
      description: 'Heal the dungeon monsters; grants experience.',
    },
  ],
  maintenance: [
    {
      id: 'repair-traps',
      title: 'Repair Traps',
      description: 'Rearm every disarmed trap; grants experience.',
    },
    {
      id: 'gather-materials',
      title: 'Gather Materials',
      description: 'Haul stone and timber for the workshop; grants materials and experience.',
    },
  ],
});

const SLAVE_LUST_TRAIN_COST = 250n;
const SLAVE_LUST_TRAIN_AMOUNT = 25;
const SLAVE_LUST_TRAIN_XP = 20;

interface RoomSlot {
  id: string;
  title: string;
  roomId: string;
  built: boolean;
  cost: bigint;
}

interface DungeonFloorSlot {
  id: string;
  title: string;
  roomId: string;
  built: boolean;
  cost: bigint;
  requiredRank: number;
}

type HeroStatId = PrimaryStatId;
type PlayerStats = PrimaryStats;

interface HeroBonus {
  upkeepDiscountPercent: number;
  manaPerNight: number;
  energyPerNight: number;
  captureExperienceBonusPercent: number;
  spellMagnitudePercent: number;
  shadowStrikeDamagePercent: number;
  preparedSpellSlots: number;
}

interface PlayerResources {
  name: string;
  classId: HeroClassId;
  level: number;
  experience: number;
  le: number;
  energy: number;
  mana: number;
  stats: PlayerStats;
  affinities: Affinities;
  statPoints: number;
  skillPoints: number;
  skills: Record<string, number>;
  equippedSkillIds: string[];
  equippedEquipmentId: string | null;
  portraitId: string | null;
  customPortraitUrl: string | null;
  customPortraitDataUrl?: string | null;
  spellRanks: Record<string, number>;
}

const STAT_DEFINITIONS: ReadonlyArray<{ id: HeroStatId; label: string; description: string }> = PRIMARY_STAT_IDS.map((id) => ({ id, ...PRIMARY_STAT_DEFINITIONS[id] }));

interface MarketSlaveOffer {
  id: string;
  name: string;
  price: bigint;
  charm: number;
  obedience: number;
  corruption: number;
  fatigue: number;
}

export interface GameState {
  dungeon: Dungeon;
  player: PlayerResources;
  day: number;
  reputationGoal: number;
  threat: number;
  researchLevel: number;
  /** Persistent external attention; distinct from immediate threat and reputation. */
  searchHeat: number;

  rank: number;
  difficulty: 'casual' | 'normal' | 'brutal';
  dayEvent: DayEventDef | null;
  knownSpellIds: Set<string>;
  preparedSpellIds: Set<string>;
  slaveRooms: RoomSlot[];
  floorSlots: DungeonFloorSlot[];
  floorRoomIds: string[];
  builtAmenities: Set<string>;
  /** Niveau des bâtiments du donjon (0 = non construit). */
  buildings: Map<string, number>;
  /** Stock d'items fabriqués à l'atelier, prêts à être équipés gratuitement. */
  itemStock: Record<string, number>;
  layoutEditing: boolean;
  activeView: GameView;
  activeTownLocationId: string | null;
  activeAmenityId: string | null;
  setupComplete: boolean;
  storyFlags: Record<string, boolean>;
  storyClues: number;
  narrativeStepId: string | null;
  activeRaid: ActiveRaid | null;
  pendingDemon: DemonAlly | null;
  marketStock: MarketSlaveOffer[];
  raidEvents: Map<string, DomainEvent[]>;
  raidReports: Map<string, RaidReportDto>;
  services: GameServices;
  nextId(): string;
  idSequence(): number;
  clockTick(): number;
  now(): number;
  advanceClock(): void;
  restoreCounters(sequence: number, tick: number): void;
}

interface GameServices {
  policies: ReturnType<typeof createOccupantPolicies>;
  placement: RoomPlacementService;
  ledger: LedgerService;
  assignment: SlaveAssignmentService;
  jobs: SlaveJobService;
  training: TrainingService;
  upgrade: UpgradeService;
  economy: DayEconomyService;
}

export type RaidReport = RaidReportDto;

interface ActiveRaid {
  id: string;
  day: number;
  world: World;
  sim: RaidSim;
  rng: SeededRandom;
  raid: RaidState;
  raiderCount: number;
  raiderIndex: number;
  raiderLevels: number[];
  raiderProfileIndexes: number[];
  raiderLevel: number;
  defeated: number;
  captured: number;
  kissed: number;
  enslaved: number;
  goldStolen: bigint;
  goldEarned: bigint;
  experienceEarned: number;
  reputationChange: number;
  defeatedRaiders: RaidDefeatedRaiderDto[];
  pendingCapture: RaidDefeatedRaiderDto | null;
  domination: Domination | null;
  dominationResult: DominationSceneDto | null;
  complete: boolean;
  report: RaidReport | null;
  raiderHealthPercent: number;
  demonAlly: DemonAlly | null;
  demonSummoned: boolean;
  raiderProfileId: string;
  allies: RaidActor[];
}

const DIFFICULTY_SETTINGS = {
  casual: { raiderHealthPercent: 80, extraRaiders: 0 },
  normal: { raiderHealthPercent: 100, extraRaiders: 0 },
  brutal: { raiderHealthPercent: 120, extraRaiders: 1 },
} as const;

const MAX_RESEARCH_LEVEL = 3;
const RESEARCH_LEVEL_COSTS: readonly bigint[] = [1500n, 4000n, 9000n];
const RAIDER_LEVEL_RESISTANCE_BONUS = 2;
const RAIDER_MAX_RESISTANCE = 80;

function planRaiderLevelBonuses(
  raiderCount: number,
  threatBudget: number,
  maxLevel: number,
): number[] {
  const levels = Array.from({ length: raiderCount }, () => 1);
  let remaining = Math.max(0, Math.floor(threatBudget) - raiderCount);
  let nextIndex = 0;
  while (remaining > 0) {
    const availableIndex = levels.findIndex(
      (level, offset) => offset >= nextIndex && level < maxLevel,
    );
    const wrappedIndex = availableIndex === -1
      ? levels.findIndex((level) => level < maxLevel)
      : availableIndex;
    if (wrappedIndex === -1) break;
    levels[wrappedIndex] = levels[wrappedIndex]! + 1;
    remaining -= 1;
    nextIndex = (wrappedIndex + 1) % levels.length;
  }
  return levels.map((level) => level - 1);
}

function planRaiderProfileIndexes(raiderCount: number, seed: number): number[] {
  const rng = new SeededRandom(seed);
  const selected: number[] = [];
  while (selected.length < raiderCount) {
    selected.push(Math.floor(rng.next() * raiderProfiles.length));
    rng.next();
  }
  return selected;
}

function createRoom(id: string, title: string, dungeonId: string, kind: Room['kind'], mediaId: string): Room {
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
      portrait: '/images/classes/dancer/average/0.webp',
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
      portrait: '/images/classes/priestess/average/0.webp',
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
      classId: 'warden',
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

interface SaveSnapshot {
  format: 'game-reprise-save';
  version: 1;
  dungeon: Dungeon;
  player: PlayerResources;
  day: number;
  reputationGoal: number;
  threat: number;
  researchLevel?: number;
  searchHeat?: number;
  rank: number;
  difficulty: GameState['difficulty'];
  dayEvent: DayEventDef | null;
  knownSpellIds: Set<string>;
  preparedSpellIds: Set<string>;
  slaveRooms: RoomSlot[];
  floorSlots: DungeonFloorSlot[];
  floorRoomIds: string[];
  builtAmenities: Set<string>;
  layoutEditing: boolean;
  setupComplete: boolean;
  storyFlags?: Record<string, boolean>;
  storyClues?: number;
  narrativeStepId?: string | null;
  marketStock: MarketSlaveOffer[];
  raidEvents: Map<string, DomainEvent[]>;
  raidReports: Map<string, RaidReportDto>;
  pendingDemon?: DemonAlly | null;
  idSequence: number;
  clockTick: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isRankRecord(value: unknown): value is Record<string, number> {
  return (
    isRecord(value) &&
    Object.entries(value).every(([key, rank]) => key.length > 0 && isInteger(rank) && rank >= 1)
  );
}

function normalizeSlaveStats(value: unknown): Record<string, number> {
  if (!isRecord(value)) {
    return {};
  }
  const stats: Record<string, number> = {};
  for (const definition of characterStats) {
    const stat = value[definition.id];
    if (isInteger(stat) && stat >= 0) {
      stats[definition.id] = stat;
    }
  }
  return stats;
}

function normalizeSlavePreferences(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
}

function normalizeSlave(slave: Slave): Slave {
  return {
    ...slave,
    stats: normalizeSlaveStats(slave.stats),
    level: isInteger(slave.level) && slave.level >= 1 ? slave.level : 1,
    experience: isInteger(slave.experience) && slave.experience >= 0 ? slave.experience : 0,
    trainingPoints:
      isInteger(slave.trainingPoints) && slave.trainingPoints >= 0 ? slave.trainingPoints : 0,
    skills: isRankRecord(slave.skills) ? slave.skills : {},
    physicalTraits: normalizeSlavePreferences(slave.physicalTraits),
    kinks: normalizeSlavePreferences(slave.kinks),
    turnOffs: normalizeSlavePreferences(slave.turnOffs),
  };
}

function isCustomPortraitDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 1_000_100 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function isManagedPortraitUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\/uploads\/portraits\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i
      .test(value)
  );
}

function validateManagedPortraitUrl(value: unknown): string | null {
  if (value === null) return null;
  if (isManagedPortraitUrl(value)) return value;
  throw new TypeError('Choose a normalized custom portrait.');
}

function normalizePlayer(value: PlayerResources): PlayerResources {
  const { customPortraitDataUrl: legacyPortrait, ...player } = value;
  const customPortraitUrl = value.customPortraitUrl ?? legacyPortrait ?? null;
  if (
    customPortraitUrl !== null &&
    !isManagedPortraitUrl(customPortraitUrl) &&
    !isCustomPortraitDataUrl(customPortraitUrl)
  ) {
    throw new TypeError('Save data contains an invalid custom hero portrait.');
  }
  return {
    ...player,
    // v1 saves used might/cunning/arcane. The normalizers perform the idempotent mapping.
    stats: normalizePrimaryStats(value.stats),
    affinities: normalizeAffinities(value.affinities),
    statPoints: isInteger(value.statPoints) && value.statPoints >= 0 ? value.statPoints : 0,
    skillPoints: isInteger(value.skillPoints) && value.skillPoints >= 0 ? value.skillPoints : 0,
    skills: isRankRecord(value.skills) ? value.skills : {},
    spellRanks: isRankRecord(value.spellRanks) ? value.spellRanks : {},
    equippedSkillIds: Array.isArray(value.equippedSkillIds)
      ? value.equippedSkillIds.filter(
          (skillId) => typeof skillId === 'string' && (value.skills[skillId] ?? 0) >= 1,
        )
      : [],
    equippedEquipmentId:
        typeof value.equippedEquipmentId === 'string' &&
        equipmentById(value.equippedEquipmentId)?.classId === value.classId
          ? value.equippedEquipmentId
          : null,
    portraitId:
      typeof value.portraitId === 'string' && portraitById(value.portraitId) !== undefined
        ? value.portraitId
        : null,
    customPortraitUrl,
  };
}

function isDemonAlly(value: unknown): value is DemonAlly {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isInteger(value.hp) &&
    isInteger(value.maxHp) &&
    value.maxHp > 0 &&
    value.hp > 0 &&
    value.hp <= value.maxHp &&
    isInteger(value.attack) &&
    value.attack > 0 &&
    isInteger(value.roomIndex) &&
    value.roomIndex >= 0
  );
}

function encodeSaveValue(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    return { __gameRepriseType: 'bigint', value: value.toString() };
  }
  if (value instanceof Map) {
    return { __gameRepriseType: 'map', value: [...value.entries()] };
  }
  if (value instanceof Set) {
    return { __gameRepriseType: 'set', value: [...value.values()] };
  }
  return value;
}

function decodeSaveValue(_key: string, value: unknown): unknown {
  if (!isRecord(value) || typeof value.__gameRepriseType !== 'string') {
    return value;
  }
  if (value.__gameRepriseType === 'bigint' && typeof value.value === 'string') {
    return BigInt(value.value);
  }
  if (value.__gameRepriseType === 'map' && Array.isArray(value.value)) {
    return new Map<unknown, unknown>(value.value as Array<[unknown, unknown]>);
  }
  if (value.__gameRepriseType === 'set' && Array.isArray(value.value)) {
    return new Set<unknown>(value.value as unknown[]);
  }
  throw new TypeError('Save data contains an invalid encoded value.');
}

export function exportSave(state: GameState): string {
  if (state.activeRaid !== null) {
    throw new Error('Save and load are only available between raids.');
  }
  const snapshot: SaveSnapshot = {
    format: 'game-reprise-save',
    version: 1,
    dungeon: state.dungeon,
    player: state.player,
    day: state.day,
    reputationGoal: state.reputationGoal,
    threat: state.threat,
    researchLevel: state.researchLevel,
    searchHeat: state.searchHeat,
    rank: state.rank,
    difficulty: state.difficulty,
    dayEvent: state.dayEvent,
    knownSpellIds: state.knownSpellIds,
    preparedSpellIds: state.preparedSpellIds,
    slaveRooms: state.slaveRooms,
    floorSlots: state.floorSlots,
    floorRoomIds: state.floorRoomIds,
    builtAmenities: state.builtAmenities,
    buildings: state.buildings,
    itemStock: state.itemStock,
    layoutEditing: state.layoutEditing,
    setupComplete: state.setupComplete,
    storyFlags: state.storyFlags,
    storyClues: state.storyClues,
    narrativeStepId: state.narrativeStepId,
    marketStock: state.marketStock,
    raidEvents: state.raidEvents,
    raidReports: state.raidReports,
    pendingDemon: state.pendingDemon,
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
  return JSON.stringify(snapshot, encodeSaveValue);
}

export function restoreSave(currentState: GameState, serialized: unknown): GameState {
  if (currentState.activeRaid !== null) {
    throw new Error('Finish the active raid before loading a save.');
  }
  if (typeof serialized !== 'string' || serialized.length === 0 || serialized.length > 5_000_000) {
    throw new TypeError('Save data must be a non-empty string under 5 MB.');
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(serialized, decodeSaveValue) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError) {
      throw new TypeError(`Save data is invalid: ${error.message}`, { cause: error });
    }
    throw error;
  }
  if (!isRecord(decoded)) {
    throw new TypeError('Save data must be an object.');
  }
  const value = decoded;
  const dungeon = value.dungeon;
  const player = value.player;
  const validDungeon =
    isRecord(dungeon) &&
    typeof dungeon.id === 'string' &&
    typeof dungeon.name === 'string' &&
    typeof dungeon.gold === 'bigint' &&
    isInteger(dungeon.reputation) &&
    isInteger(dungeon.version) &&
    dungeon.rooms instanceof Map &&
    dungeon.slaves instanceof Map &&
    dungeon.upgrades instanceof Map &&
    Array.isArray(dungeon.ledger);
  const validPlayer =
    isRecord(player) &&
    typeof player.name === 'string' &&
    typeof player.classId === 'string' &&
    HERO_CLASSES.some((heroClass) => heroClass.id === player.classId) &&
    isInteger(player.level) &&
    isInteger(player.experience) &&
    isInteger(player.le) &&
    isInteger(player.energy) &&
    isInteger(player.mana);
  if (
    value.format !== 'game-reprise-save' ||
    value.version !== 1 ||
    !validDungeon ||
    !validPlayer ||
    !isInteger(value.day) ||
    !isInteger(value.reputationGoal) ||
    !isInteger(value.threat) ||
    !isInteger(value.rank) ||
    (value.difficulty !== 'casual' && value.difficulty !== 'normal' && value.difficulty !== 'brutal') ||
    !(value.knownSpellIds instanceof Set) ||
    !(value.preparedSpellIds instanceof Set) ||
    !Array.isArray(value.slaveRooms) ||
    !Array.isArray(value.floorSlots) ||
    !Array.isArray(value.floorRoomIds) ||
    !(value.builtAmenities instanceof Set) ||
    (value.buildings !== undefined && !(value.buildings instanceof Map)) ||
    (value.itemStock !== undefined && !isRecord(value.itemStock)) ||
    typeof value.layoutEditing !== 'boolean' ||
    value.setupComplete !== true ||
    !Array.isArray(value.marketStock) ||
    !(value.raidEvents instanceof Map) ||
    !(value.raidReports instanceof Map) ||
    (value.pendingDemon !== undefined &&
      value.pendingDemon !== null &&
      !isDemonAlly(value.pendingDemon)) ||
    !isInteger(value.idSequence) ||
    !isInteger(value.clockTick)
  ) {
    throw new TypeError('Save data has an unsupported format or invalid game state.');
  }

  const snapshot = value as unknown as SaveSnapshot;
  const state = createGameState();
  for (const [slaveId, slave] of snapshot.dungeon.slaves) {
    snapshot.dungeon.slaves.set(slaveId, normalizeSlave(slave));
  }
  state.dungeon = snapshot.dungeon;
  state.player = normalizePlayer(snapshot.player);
  state.day = snapshot.day;
  state.reputationGoal = snapshot.reputationGoal;
  state.threat = snapshot.threat;
  state.researchLevel = Math.max(
    0,
    Math.min(MAX_RESEARCH_LEVEL, isInteger(snapshot.researchLevel) ? snapshot.researchLevel : 0),
  );
  state.searchHeat = typeof snapshot.searchHeat === 'number'
    ? Math.max(0, Math.min(4, Math.floor(snapshot.searchHeat)))
    : 0;
  state.rank = snapshot.rank;
  state.difficulty = snapshot.difficulty;
  state.dayEvent = snapshot.dayEvent;
  state.knownSpellIds = snapshot.knownSpellIds;
  state.preparedSpellIds = snapshot.preparedSpellIds;
  // Give old saves the starter mana-drain spell without removing any choice.
  state.knownSpellIds.add('spank');
  state.slaveRooms = snapshot.slaveRooms;
  state.floorSlots = snapshot.floorSlots;
  state.floorRoomIds = snapshot.floorRoomIds;
  state.builtAmenities = snapshot.builtAmenities;
  state.buildings =
    snapshot.buildings instanceof Map
      ? new Map(
          [...snapshot.buildings].filter(
            (entry): entry is [string, number] =>
              typeof entry[0] === 'string' &&
              buildingFor(entry[0]) !== undefined &&
              isInteger(entry[1]) &&
              entry[1] >= 0 &&
              entry[1] <= (buildingFor(entry[0])?.maxLevel ?? MAX_BUILDING_LEVEL),
          ),
        )
      : new Map(BUILDING_DEFINITIONS.map((building) => [building.id, 0]));
  // Les bâtiments manquants d'une vieille sauvegarde démarrent au niveau 0.
  for (const building of BUILDING_DEFINITIONS) {
    if (!state.buildings.has(building.id)) {
      state.buildings.set(building.id, 0);
    }
  }
  state.itemStock =
    snapshot.itemStock !== undefined && isRecord(snapshot.itemStock)
      ? Object.fromEntries(
          Object.entries(snapshot.itemStock).filter(
            (entry) => typeof entry[1] === 'number' && isInteger(entry[1]) && entry[1] > 0,
          ),
        )
      : {};
  // Les matériaux d'une vieille sauvegarde démarrent vides, plafonnés par l'entrepôt.
  snapshot.dungeon.materials = Math.max(
    0,
    Math.min(
      BASE_MATERIALS_CAP + STOREROOM_CAP_PER_LEVEL * (state.buildings.get('storeroom') ?? 0),
      isInteger(snapshot.dungeon.materials) ? snapshot.dungeon.materials! : 0,
    ),
  );
  state.layoutEditing = snapshot.layoutEditing;
  state.setupComplete = snapshot.setupComplete;
  state.storyFlags =
    snapshot.storyFlags !== undefined && isRecord(snapshot.storyFlags)
      ? Object.fromEntries(
          Object.entries(snapshot.storyFlags).filter((entry) => typeof entry[1] === 'boolean'),
        )
      : {};
  state.storyClues =
    snapshot.storyClues !== undefined && isInteger(snapshot.storyClues) ? snapshot.storyClues : 0;
  state.narrativeStepId =
    snapshot.narrativeStepId !== undefined && typeof snapshot.narrativeStepId === 'string'
      ? snapshot.narrativeStepId
      : null;
  state.marketStock = snapshot.marketStock;
  state.raidEvents = snapshot.raidEvents;
  state.raidReports = snapshot.raidReports;
  state.pendingDemon = snapshot.pendingDemon ?? null;
  state.activeView = 'main-menu';
  state.activeTownLocationId = null;
  state.activeAmenityId = null;
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
  return state;
}

function makeAction(
  id: RoomActionId,
  label: string,
  enabled: boolean,
  disabledReason: string,
  payload?: Readonly<Record<string, string | number | boolean>>,
  confirm?: string,
): RoomAction {
  return {
    id,
    label,
    enabled,
    ...(enabled ? {} : { disabledReason }),
    ...(payload === undefined ? {} : { payload }),
    ...(confirm === undefined ? {} : { confirm }),
  };
}

function makeDungeonAction(
  id: DungeonAction['id'],
  label: string,
  enabled: boolean,
  disabledReason: string,
  payload?: Readonly<Record<string, string | number | boolean>>,
): DungeonAction {
  return {
    id,
    label,
    enabled,
    ...(enabled ? {} : { disabledReason }),
    ...(payload === undefined ? {} : { payload }),
  };
}

const PROLOGUE_COMPLETED_FLAG = 'PROLOGUE_DONE';
const TUTORIAL_SKIPPED_FLAG = 'TUTORIAL_SKIPPED';

function hasStoryFlag(state: GameState, flag: string): boolean {
  return state.storyFlags[flag] === true;
}

function setStoryFlag(state: GameState, flag: string, value = true): void {
  state.storyFlags[flag] = value;
}

function setNarrativeStep(state: GameState, stepId: string): void {
  if (PROLOGUE_STEPS[stepId] === undefined) {
    throw new Error(`Unknown narrative step "${stepId}".`);
  }
  setStoryFlag(state, `SEEN_${stepId}`);
  if (stepId === 'prologue-abduction') {
    setStoryFlag(state, 'FLAG_KAEL_TAKEN');
    setStoryFlag(state, 'FLAG_NTR_UNLOCKED');
  }
  state.narrativeStepId = stepId;
}

function prologueNarrativeEnabled(state: GameState): boolean {
  return (
    state.setupComplete &&
    hasStoryFlag(state, 'PROLOGUE_STARTED') &&
    !hasStoryFlag(state, PROLOGUE_COMPLETED_FLAG) &&
    !hasStoryFlag(state, TUTORIAL_SKIPPED_FLAG)
  );
}

/** Re-opens the next unseen prologue beat based on the current raid state. */
function updatePrologueNarrativeFromRaid(state: GameState): void {
  const active = state.activeRaid;
  if (!prologueNarrativeEnabled(state) || active === null || state.narrativeStepId !== null) {
    return;
  }
  const raid = active.raid;
  const nextStep =
    raid.trapEncounter !== null
      ? 'prologue-trap'
      : raid.battle !== null
        ? 'prologue-battle'
        : raid.inCorridor
          ? 'prologue-corridor'
          : null;
  if (nextStep !== null && !hasStoryFlag(state, `SEEN_${nextStep}`)) {
    setNarrativeStep(state, nextStep);
  }
}

function narrativeStepDto(step: NarrativeStep) {
  return {
    stepId: step.id,
    speaker: step.speaker,
    text: step.text,
    choices: (step.choices ?? []).map((choice) => ({
      id: choice.id,
      label: choice.label,
      flag: choice.flag,
    })),
    skippable: true,
  };
}

function getRoom(state: GameState, roomId: string): Room {
  const room = state.dungeon.rooms.get(roomId);
  if (room === undefined) {
    throw new Error(`Room ${roomId} was not built.`);
  }
  return room;
}

function getAvailableSlave(state: GameState): Slave | undefined {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => slave.roomId === null)
    .sort((left, right) => left.id.localeCompare(right.id))[0];
}

/**
 * Slave affectable à une salle de monstres : toute slave non déjà postée
 * dans une floor room (donc sans room, ou dans une slave room).
 */
function getPostableSlave(state: GameState): Slave | undefined {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => {
      if (slave.roomId === null) {
        return true;
      }
      const room = state.dungeon.rooms.get(slave.roomId);
      return room !== undefined && room.kind === 'slave_room';
    })
    .sort((left, right) => left.id.localeCompare(right.id))[0];
}

function getAvailableSlaveRoom(state: GameState): RoomSlot | undefined {
  return state.slaveRooms.find(
    (slot) => slot.built && getRoom(state, slot.roomId).occupants.length === 0,
  );
}

function roomOccupantDto(state: GameState, occupant: Occupant | null, roomTier = 1) {
  if (occupant === null) {
    return null;
  }
  if (occupant.kind === 'slave') {
    const slave = state.dungeon.slaves.get(occupant.slaveId);
    return {
      kind: 'slave' as const,
      icon: 'slave',
      label: slave?.name ?? occupant.slaveId,
      ...(slave?.portrait === undefined || slave.portrait === null ? {} : { image: slave.portrait }),
      ...(slave?.level === undefined ? {} : { level: slave.level }),
    };
  }
  if (occupant.kind === 'trap') {
    const definition = traps.find((item) => item.id === occupant.trapId);
    return {
      kind: 'trap' as const,
      icon: 'trap',
      label: definition?.title ?? occupant.trapId,
      ...(definition === undefined ? {} : { image: definition.image }),
      level: roomTier,
      effect: occupant.effect,
      magnitude: occupant.magnitude,
      armed: occupant.armed,
    };
  }
  const definition = monsters.find((item) => item.id === occupant.monsterId);
  const evolution = definition?.evolutions.find((item) => item.id === occupant.evolutionId);
  return {
    kind: 'monster' as const,
    icon: 'monster',
    label: evolution?.title ?? definition?.title ?? occupant.monsterId,
    ...(evolution?.image === undefined
      ? definition === undefined
        ? {}
        : { image: definition.image }
      : { image: evolution.image }),
    level: occupant.level,
    experience: occupant.experience,
    experienceToNextLevel: MONSTER_EXPERIENCE_TO_LEVEL,
    hp: occupant.hp,
    attack: occupant.attack,
    ...(definition === undefined ? {} : { combatStyle: definition.combatStyle }),
    ...(definition === undefined || definition.lustAttack <= 0 ? {} : { lustAttack: definition.lustAttack }),
    evolution: evolution?.title ?? 'Base Form',
    evolutions: definition === undefined || occupant.evolutionId !== null
      ? []
      : definition.evolutions
          .filter((item) => occupant.level >= item.requiredLevel)
          .map((item) => item.title),
  };
}

function starterDefenses(state: GameState): { trap: boolean; monster: boolean } {
  let trap = false;
  let monster = false;
  for (const roomId of state.floorRoomIds) {
    const occupants = getRoom(state, roomId).occupants;
    trap ||= occupants.some((occupant) => occupant.kind === 'trap');
    monster ||= occupants.some((occupant) => occupant.kind === 'monster');
  }
  return { trap, monster };
}

function hasStarterDefenses(state: GameState): boolean {
  const defenses = starterDefenses(state);
  return defenses.trap && defenses.monster;
}

function heroClassFor(classId: HeroClassId): HeroClassDef {
  const heroClass = HERO_CLASSES.find((candidate) => candidate.id === classId);
  if (heroClass === undefined) {
    throw new Error(`Unknown hero class "${classId}".`);
  }
  return heroClass;
}

function skillAvailableForHero(state: GameState, skillId: string): boolean {
  const skill = skillById(skillId);
  return (
    skill !== undefined &&
    (skill.classId === 'any' || skill.classId === state.player.classId) &&
    state.player.level >= skill.requiredLevel
  );
}

function heroBonus(state: GameState): HeroBonus {
  const bonus: HeroBonus = {
    upkeepDiscountPercent: 0,
    manaPerNight: 0,
    energyPerNight: 0,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 0,
    preparedSpellSlots: 0,
  };
  for (const skillId of state.player.equippedSkillIds) {
    const rank = state.player.skills[skillId] ?? 0;
    const skill = skillById(skillId);
    if (
      skill === undefined ||
      rank < 1 ||
      (skill.classId !== 'any' && skill.classId !== state.player.classId)
    ) {
      continue;
    }
    bonus.upkeepDiscountPercent += (skill.effects.upkeepDiscountPercent ?? 0) * rank;
    bonus.manaPerNight += (skill.effects.manaPerNight ?? 0) * rank;
    bonus.energyPerNight += (skill.effects.energyPerNight ?? 0) * rank;
    bonus.captureExperienceBonusPercent +=
      (skill.effects.captureExperienceBonusPercent ?? 0) * rank;
    bonus.spellMagnitudePercent += (skill.effects.spellMagnitudePercent ?? 0) * rank;
    bonus.shadowStrikeDamagePercent += (skill.effects.shadowStrikeDamagePercent ?? 0) * rank;
    bonus.preparedSpellSlots += (skill.effects.preparedSpellSlots ?? 0) * rank;
  }
  return bonus;
}

function heroEquipmentBonus(state: GameState) {
  const item = state.player.equippedEquipmentId === null
    ? undefined
    : equipmentById(state.player.equippedEquipmentId);
  const multiplier = 1 + heroClassFor(state.player.classId).equipmentEffectivenessPercent / 100;
  return {
    shadowStrikeDamage: (item?.effects.shadowStrikeDamage ?? 0) * multiplier,
    spellMagnitudePercent: (item?.effects.spellMagnitudePercent ?? 0) * multiplier,
    captureExperienceBonusPercent:
      (item?.effects.captureExperienceBonusPercent ?? 0) * multiplier,
  };
}

function heroUpkeepDiscountPercent(state: GameState): number {
  const classDiscount = heroClassFor(state.player.classId).upkeepDiscountPercent;
  return Math.min(MAX_UPKEEP_DISCOUNT_PERCENT, classDiscount + heroBonus(state).upkeepDiscountPercent);
}

function heroCaptureExperienceBonusPercent(state: GameState): number {
  const classBonus = heroClassFor(state.player.classId).captureExperienceBonusPercent;
  const cunningBonus =
    Math.max(0, state.player.stats.espionage - BASE_STAT_VALUE) *
    CUNNING_CAPTURE_EXPERIENCE_BONUS_PERCENT;
  return classBonus + cunningBonus + heroBonus(state).captureExperienceBonusPercent +
    heroEquipmentBonus(state).captureExperienceBonusPercent;
}

function heroManaPerNight(state: GameState): number {
  return heroClassFor(state.player.classId).manaPerNight + heroBonus(state).manaPerNight;
}

function heroEnergyPerNight(state: GameState): number {
  return 1 + heroBonus(state).energyPerNight;
}

function heroPreparedSpellLimit(state: GameState): number {
  return MAX_PREPARED_SPELLS + heroBonus(state).preparedSpellSlots;
}

function spellRankFor(state: GameState, spellId: string): number {
  return Math.max(1, Math.min(MAX_SPELL_RANK, state.player.spellRanks[spellId] ?? 1));
}

function spellMagnitudeBonusPercent(state: GameState, spellId: string): number {
  const rankBonus = (spellRankFor(state, spellId) - 1) * SPELL_RANK_MAGNITUDE_BONUS_PERCENT;
  const arcaneBonus =
    Math.max(0, state.player.stats.magic - BASE_STAT_VALUE) *
    ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT;
  const classBonus = heroClassFor(state.player.classId).spellMagnitudePercent;
  const skillBonus = heroBonus(state).spellMagnitudePercent;
  return rankBonus + arcaneBonus + classBonus + skillBonus +
    heroEquipmentBonus(state).spellMagnitudePercent;
}

function shadowStrikeDamage(state: GameState): number {
  const mightBonus =
    Math.max(0, state.player.stats.strength - BASE_STAT_VALUE) * MIGHT_SHADOW_STRIKE_BONUS;
  const classBonus = heroClassFor(state.player.classId).shadowStrikeDamagePercent;
  const skillBonus = heroBonus(state).shadowStrikeDamagePercent;
  const damage = Math.floor(
    (SHADOW_STRIKE_BASE_DAMAGE + mightBonus) * (1 + (classBonus + skillBonus) / 100),
  );
  return damage + heroEquipmentBonus(state).shadowStrikeDamage;
}

function updateHero(state: GameState, payload: Readonly<Record<string, unknown>>): void {
  const name = payload.name;
  const classId = payload.classId;
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 24) {
    throw new TypeError('Enter a hero name between 1 and 24 characters.');
  }
  if (
    typeof classId !== 'string' ||
    !HERO_CLASSES.some((heroClass) => heroClass.id === classId)
  ) {
    throw new TypeError('Choose a valid hero class.');
  }
  const portraitUpdate = Object.hasOwn(payload, 'portraitUrl')
    ? { url: validateManagedPortraitUrl(payload.portraitUrl) }
    : undefined;
  state.player.name = name.trim();
  const previousClassId = state.player.classId;
  state.player.classId = classId as HeroClassId;
  if (
    previousClassId !== state.player.classId &&
    state.player.equippedEquipmentId !== null &&
    equipmentById(state.player.equippedEquipmentId)?.classId !== state.player.classId
  ) {
    state.player.equippedEquipmentId = null;
  }
  if (previousClassId !== state.player.classId) {
    state.player.equippedSkillIds = state.player.equippedSkillIds.filter((skillId) => {
      const skill = skillById(skillId);
      return skill?.classId === 'any' || skill?.classId === state.player.classId;
    });
  }
  if (portraitUpdate !== undefined) {
    state.player.customPortraitUrl = portraitUpdate.url;
    if (portraitUpdate.url !== null) {
      state.player.portraitId = null;
    }
  }
  state.dungeon.version += 1;
}

function heroSkillDto(state: GameState, skillId: string): HeroSkillDto {
  const skill = skillById(skillId);
  if (skill === undefined) {
    throw new Error(`Unknown skill "${skillId}".`);
  }
  const rank = state.player.skills[skill.id] ?? 0;
  const unlocked = rank >= 1;
  const equipped = state.player.equippedSkillIds.includes(skill.id);
  const levelOk = state.player.level >= skill.requiredLevel;
  const classOk = skill.classId === 'any' || skill.classId === state.player.classId;
  const points = state.player.skillPoints;
  const lockReason = !levelOk
    ? `Requires level ${skill.requiredLevel}.`
    : !classOk
      ? `Requires the ${heroClassFor(skill.classId as HeroClassId).title} class.`
      : '';
  const actions: DungeonAction[] = [];
  if (!unlocked) {
    actions.push(
      makeDungeonAction(
        'unlock-skill',
        'Unlock · 1 Skill Point',
        levelOk && classOk && points >= 1,
        lockReason !== '' ? lockReason : 'No Skill Points available.',
        { skillId: skill.id },
      ),
    );
  } else {
    actions.push(
      makeDungeonAction(
        'upgrade-skill',
        rank >= skill.maxRank ? 'Rank Maximum' : `Improve to Rank ${rank + 1} · 1 Skill Point`,
        rank < skill.maxRank && points >= 1,
        rank >= skill.maxRank
          ? 'This skill already reached its maximum rank.'
          : 'No Skill Points available.',
        { skillId: skill.id },
      ),
    );
    actions.push(
      equipped
        ? makeDungeonAction('unequip-skill', 'Unequip', true, '', { skillId: skill.id })
        : makeDungeonAction(
            'equip-skill',
            'Equip',
            classOk && state.player.equippedSkillIds.length < MAX_EQUIPPED_SKILLS,
            !classOk
              ? `Requires the ${skill.classId === 'any' ? 'any class' : heroClassFor(skill.classId).title} class.`
              : `Equip no more than ${MAX_EQUIPPED_SKILLS} skills.`,
            { skillId: skill.id },
          ),
    );
  }
  return {
    id: skill.id,
    title: skill.title,
    description: skill.description,
    image: skill.image,
    classId: skill.classId,
    requiredLevel: skill.requiredLevel,
    rank,
    maxRank: skill.maxRank,
    unlocked,
    equipped,
    actions,
  };
}

function heroDto(state: GameState) {
  const selectedClass = HERO_CLASSES.find((heroClass) => heroClass.id === state.player.classId);
  if (selectedClass === undefined) {
    throw new Error(`Unknown hero class "${state.player.classId}".`);
  }
  const selectedPortrait =
    state.player.portraitId !== null ? portraitById(state.player.portraitId) : undefined;
  return {
    name: state.player.name,
    classId: selectedClass.id,
    classTitle: selectedClass.title,
    passiveTitle: selectedClass.passiveTitle,
    passiveDescription: selectedClass.passiveDescription,
    classes: HERO_CLASSES.map(({ id, title, passiveTitle, passiveDescription }) => ({
      id,
      title,
      passiveTitle,
      passiveDescription,
    })),
    level: state.player.level,
    experience: state.player.experience,
    experienceToNextLevel:
      state.player.level >= MAX_PLAYER_LEVEL
        ? 0
        : state.player.level * 100 - state.player.experience,
    statPoints: state.player.statPoints,
    skillPoints: state.player.skillPoints,
    stats: STAT_DEFINITIONS.map((definition) => ({
      id: definition.id,
      label: definition.label,
      value: state.player.stats[definition.id],
      description: definition.description,
      action: makeDungeonAction(
        'allocate-stat',
        `+1 ${definition.label}`,
        state.player.statPoints >= 1,
        'No Stat Points available.',
        { stat: definition.id },
      ),
    })),
    affinities: AFFINITY_IDS.map((id) => ({ id, value: state.player.affinities[id] })),
    skills: skills.map((skill) => heroSkillDto(state, skill.id)),
    equipment: equipment.map((item) => {
      const compatible = item.classId === state.player.classId;
      const equipped = item.id === state.player.equippedEquipmentId;
      return {
        id: item.id,
        title: item.title,
        description: item.description,
        image: item.image,
        classId: item.classId,
        equipped,
        action: makeDungeonAction(
          equipped ? 'unequip-equipment' : 'equip-equipment',
          equipped ? 'Unequip' : 'Equip',
          equipped || compatible,
          `Requires the ${heroClassFor(item.classId).title} class.`,
          { equipmentId: item.id },
        ),
      };
    }),
    portrait: {
      id: state.player.portraitId,
      url: state.player.customPortraitUrl ?? selectedPortrait?.url ?? null,
    },
    portraits: portraits.map((portrait) => ({
      id: portrait.id,
      title: portrait.title,
      url: portrait.url,
      selected: portrait.id === state.player.portraitId,
      action: makeDungeonAction(
        'set-portrait',
        portrait.id === state.player.portraitId ? 'Selected' : 'Set Portrait',
        portrait.id !== state.player.portraitId,
        '',
        { portraitId: portrait.id },
      ),
    })),
  };
}

export function dungeonDto(state: GameState) {
  const researchCost = RESEARCH_LEVEL_COSTS[state.researchLevel] ?? 0n;
  const menuActions = [
    makeDungeonAction(
      'upgrade-research',
      state.researchLevel >= MAX_RESEARCH_LEVEL
        ? `Research · Mastered (${MAX_RESEARCH_LEVEL})`
        : `Research · Level ${state.researchLevel + 1} (${researchCost} Gold)`,
      state.researchLevel < MAX_RESEARCH_LEVEL && state.dungeon.gold >= researchCost,
      state.researchLevel >= MAX_RESEARCH_LEVEL
        ? 'Research is already mastered.'
        : 'Not enough Gold.',
    ),
    makeDungeonAction('open-dungeon-manager', 'Dungeon Manager', true, ''),
    makeDungeonAction('open-slave-rooms', 'Slave Rooms', true, ''),
    makeDungeonAction('open-buildings', 'Buildings & Workshop', true, ''),
    makeDungeonAction('open-amenities', 'Amenities', true, ''),
    makeDungeonAction('open-town', 'Town', true, ''),
    makeDungeonAction('open-guidebook', 'Guidebook', true, ''),
    makeDungeonAction('open-slave-packs', 'Slave Packs', true, ''),
    makeDungeonAction('save-load', 'Save / Load', true, ''),
    makeDungeonAction('end-day', 'End Day', true, ''),
  ];
  const actions = !state.setupComplete
    ? [
        ...(['casual', 'normal', 'brutal'] as const).map((difficulty) =>
          makeDungeonAction(
            'set-difficulty',
            `${difficulty[0]!.toUpperCase()}${difficulty.slice(1)}${state.difficulty === difficulty ? ' · Selected' : ''}`,
            true,
            '',
            { difficulty },
          ),
        ),
        makeDungeonAction(
          'start-game',
          'Begin Game',
          hasStarterDefenses(state),
          'Choose one trap and one monster in two different rooms first.',
        ),
      ]
    : state.activeRaid !== null && !state.activeRaid.complete
      ? raidActions(state)
      : state.activeView === 'main-menu'
        ? menuActions
        : state.activeView === 'quick-menu'
          ? [
              ...menuActions.slice(0, 4),
              makeDungeonAction('main-menu', 'Main Menu', true, ''),
            ]
          : state.activeView === 'hero'
            ? [
                makeDungeonAction('main-menu', 'Main Menu', true, ''),
                makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
              ]
            : state.activeView === 'amenities'
              ? [
                  makeDungeonAction('main-menu', 'Main Menu', true, ''),
                  makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                ]
              : state.activeView === 'amenity-room'
                ? [
                    makeDungeonAction('back-to-amenities', 'Back to Amenities', true, ''),
                    makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                  ]
                : state.activeView === 'town'
                  ? [
                      makeDungeonAction('main-menu', 'Main Menu', true, ''),
                      makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                    ]
                  : state.activeView === 'town-location'
                    ? [
                        makeDungeonAction('back-to-town', 'Back to Town', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                      ]
                    : [
                        ...(state.activeView === 'dungeon-manager' || state.activeView === 'slave-room-manager'
                          ? [makeDungeonAction('edit-layout', state.layoutEditing ? 'Finish Layout' : 'Edit Layout', true, '')]
                          : []),
                        makeDungeonAction('main-menu', 'Main Menu', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                        makeDungeonAction('end-day', 'End Day', true, ''),
                      ];
  const navigation = !state.setupComplete || (state.activeRaid !== null && !state.activeRaid.complete)
    ? []
    : [
        makeDungeonAction('main-menu', 'Main Menu', true, ''),
        makeDungeonAction('open-dungeon-manager', 'Dungeon', true, ''),
          makeDungeonAction('open-hero', 'Character', true, ''),
        makeDungeonAction('open-slave-rooms', 'Slave Rooms', true, ''),
        makeDungeonAction('open-buildings', 'Buildings', true, ''),
        makeDungeonAction('open-amenities', 'Amenities', true, ''),
        makeDungeonAction('open-town', 'Town', true, ''),
        makeDungeonAction('open-raid-diary', 'Raid Diary', true, ''),
      ];
  return {
    id: state.dungeon.id,
    name: state.dungeon.name,
    gold: state.dungeon.gold.toString(),
    reputation: state.dungeon.reputation,
    version: state.dungeon.version,
    level: state.player.level,
    experience: state.player.experience,
    le: state.player.le,
    energy: state.player.energy,
    mana: state.player.mana,
    hero: heroDto(state),
    day: state.day,
    threat: state.threat,
    researchLevel: state.researchLevel,
    searchHeat: state.searchHeat,
    rank: state.rank,
    difficulty: state.difficulty,
    event: state.dayEvent === null
      ? { id: 'none', title: 'No Events', description: '' }
      : {
          id: state.dayEvent.id,
          title: state.dayEvent.title,
          description: state.dayEvent.description,
        },
    reputationGoal: state.reputationGoal,
    materials: dungeonMaterials(state),
    materialsCap: materialsCap(state),
    buildings: listBuildingDtos(state),
    crafting: listCraftRecipeDtos(state),
    view: state.activeView,
    narrative:
      state.narrativeStepId === null
        ? null
        : narrativeStepDto(PROLOGUE_STEPS[state.narrativeStepId]!),
    storyFlags: { ...state.storyFlags },
    storyClues: state.storyClues,
    raid: state.activeRaid === null ? null : raidView(state),
    capturePending:
      state.activeRaid?.pendingCapture === null || state.activeRaid === null
        ? null
        : {
            ...state.activeRaid.pendingCapture!,
            domination: state.activeRaid.dominationResult,
          },
    news: [
      'The Slave Market has new slaves and classes available.',
      'The Quest Board in the Adventurers’ Guild has new postings.',
    ],
    actions,
    navigation,
  };
}

const TOWN_LOCATIONS = [
  {
    id: 'slave-market',
    title: 'Slave Market',
    description: 'Meet the market manager and see the slaves and classes available today.',
    image: '/images/town/slave_market.webp',
    enabled: true,
  },
  {
    id: 'treasure-shop',
    title: 'Treasure Shop',
    description: 'Browse the treasures brought in by traders and adventurers.',
    image: '/images/town/treasure_shop.webp',
    enabled: true,
  },
  {
    id: 'arcane-emporium',
    title: 'Arcane Emporium',
    description: 'Explore the magical books and wares lining the shelves.',
    image: '/images/town/arcane_emporium.webp',
    enabled: true,
  },
  {
    id: 'adventurers-guild',
    title: "Adventurer's Guild",
    description: 'Visit the meeting hall and check the adventurers and quest board.',
    image: '/images/town/adventurers_guild.webp',
    enabled: true,
  },
  {
    id: 'dragonscale-forge',
    title: 'Dragonscale Forge',
    description: 'Craft and improve equipment once the forge is unlocked.',
    image: '/images/town/dragonscale_forge.webp',
    enabled: false,
  },
  {
    id: 'unknown-6',
    title: 'Under Construction',
    description: 'This part of town has not opened yet.',
    image: '/images/misc/unknown.webp',
    enabled: false,
  },
  {
    id: 'unknown-7',
    title: 'Under Construction',
    description: 'This part of town has not opened yet.',
    image: '/images/misc/unknown.webp',
    enabled: false,
  },
] as const;

export function townDto(state: GameState): TownDto {
  return {
    locations: TOWN_LOCATIONS.map((location) => {
      const unlocked = location.id !== 'dragonscale-forge' || state.rank >= 100;
      const enabled = location.enabled && unlocked;
      return {
        ...location,
        enabled,
        ...(!enabled ? { disabledReason: 'Currently unavailable.' } : {}),
        action: makeDungeonAction(
          'enter-town-location',
          'Enter',
          enabled,
          'Currently unavailable.',
          { locationId: location.id },
        ),
      };
    }),
  };
}

export function townLocationDto(state: GameState): TownLocationDetailDto {
  const location = TOWN_LOCATIONS.find((item) => item.id === state.activeTownLocationId);
  if (location === undefined || !townDto(state).locations.find((item) => item.id === location.id)?.enabled) {
    throw new Error('Town location not found.');
  }
  const hasAvailableSlaveRoom = getAvailableSlaveRoom(state) !== undefined;
  let offers: TownOfferDto[] = [];
  if (location.id === 'slave-market') {
    offers = state.marketStock.map((offer) => {
      const enabled = hasAvailableSlaveRoom && state.dungeon.gold >= offer.price;
      return {
        id: offer.id,
        title: offer.name,
        description: `Charm ${offer.charm} · Obedience ${offer.obedience} · Corruption ${offer.corruption}`,
        cost: offer.price.toString(),
        action: makeDungeonAction(
          'purchase-market-slave',
          `Buy · ${offer.price} Gold`,
          enabled,
          !hasAvailableSlaveRoom ? 'Build or empty a slave room first.' : 'Not enough Gold.',
          { offerId: offer.id },
        ),
      };
    });
  } else if (location.id === 'treasure-shop') {
    const enabled = state.player.mana < 10 && state.dungeon.gold >= MANA_PHIAL_COST;
    offers = [{
      id: 'mana-phial',
      title: 'Mana Phial',
      description: 'Restore 2 Mana immediately.',
      cost: MANA_PHIAL_COST.toString(),
      action: makeDungeonAction(
        'purchase-treasure',
        `Buy · ${MANA_PHIAL_COST} Gold`,
        enabled,
        state.player.mana >= 10 ? 'Mana is already full.' : 'Not enough Gold.',
        { itemId: 'mana-phial' },
      ),
    }];
  } else if (location.id === 'arcane-emporium') {
    offers = spells
      .filter((spell) => SPELL_COSTS[spell.id] !== undefined)
      .map((spell) => {
        const cost = SPELL_COSTS[spell.id]!;
        const known = state.knownSpellIds.has(spell.id);
        const levelOk = state.player.level >= spell.requiredLevel;
        const enabled = !known && levelOk && state.dungeon.gold >= cost;
        return {
          id: spell.id,
          title: spell.title,
          image: spell.image,
          description: spellDescription(spell),
          cost: cost.toString(),
          action: makeDungeonAction(
            'purchase-spell',
            known ? 'Learned' : `Learn · ${cost} Gold`,
            enabled,
            known
              ? 'Already learned.'
              : !levelOk
                ? `Requires level ${spell.requiredLevel}.`
                : 'Not enough Gold.',
            { spellId: spell.id },
          ),
        };
      });
  }
  return {
    id: location.id,
    title: location.title,
    description: location.description,
    image: location.image,
    available: true,
    message:
      location.id === 'slave-market'
        ? 'Browse the available slaves. You need an empty slave room and enough Gold to buy one.'
        : location.id === 'adventurers-guild'
          ? 'The guild is open. Check back for quests and new adventurers.'
          : location.id === 'arcane-emporium'
            ? 'Buy spells here, then prepare up to four from Loki’s Quarters.'
            : 'Purchase a Mana Phial to restore Mana before the next raid.',
    ...(offers.length === 0 ? {} : { offers }),
  };
}

export function amenitiesDto(state: GameState): AmenityDto[] {
  return AMENITY_DEFINITIONS.map((amenity) => {
    const built = state.builtAmenities.has(amenity.id);
    const locked = 'locked' in amenity && amenity.locked === true;
    const cost = 'cost' in amenity ? amenity.cost : undefined;
    const enabled = built || (!locked && cost !== undefined && state.dungeon.gold >= cost);
    const actionId = built ? 'enter-amenity' : 'build-amenity';
    const reason = locked
      ? 'Complete the related mission to unlock this room.'
      : cost !== undefined && state.dungeon.gold < cost
        ? 'Not enough Gold.'
        : '';
    return {
      id: amenity.id,
      title: amenity.title,
      description: amenity.description,
      image: amenity.image,
      built,
      ...(cost === undefined ? {} : { cost: cost.toString() }),
      action: makeDungeonAction(
        actionId,
        built ? 'Enter' : cost === undefined ? 'Locked' : `Build · ${cost} Gold`,
        enabled,
        reason,
        { amenityId: amenity.id },
      ),
    };
  });
}

export function amenityDetailDto(state: GameState): AmenityDetailDto {
  const amenity = AMENITY_DEFINITIONS.find((item) => item.id === state.activeAmenityId);
  if (amenity === undefined || !state.builtAmenities.has(amenity.id)) {
    throw new Error('Amenity not found.');
  }
  // Covers games already resident in memory while this starter spell was added.
  state.knownSpellIds.add('spank');
  return {
    id: amenity.id,
    title: amenity.title,
    description: amenity.description,
    image: amenity.image,
    ...(amenity.id !== 'player-quarters'
      ? {}
      : {
          spellbook: spells.map((spell) => {
            const known = state.knownSpellIds.has(spell.id);
            const prepared = state.preparedSpellIds.has(spell.id);
            const rank = spellRankFor(state, spell.id);
            const enabled = known &&
              (prepared
                ? state.preparedSpellIds.size > 1
                : state.preparedSpellIds.size < heroPreparedSpellLimit(state));
            const upgradeEnabled =
              known &&
              rank < MAX_SPELL_RANK &&
              state.player.level >= spell.requiredLevel &&
              state.dungeon.gold >= SPELL_UPGRADE_COST;
            return {
              id: spell.id,
              title: spell.title,
              image: spell.image,
              known,
              prepared,
              rank,
              maxRank: MAX_SPELL_RANK,
              requiredLevel: spell.requiredLevel,
              action: makeDungeonAction(
                'toggle-prepared-spell',
                !known ? 'Not Learned' : prepared ? 'Unprepare' : 'Prepare',
                enabled,
                !known
                  ? 'Learn this spell at the Arcane Emporium.'
                  : prepared
                    ? 'Keep at least one spell prepared.'
                    : `Prepare no more than ${heroPreparedSpellLimit(state)} spells.`,
                { spellId: spell.id },
              ),
              upgradeAction: makeDungeonAction(
                'upgrade-spell',
                rank >= MAX_SPELL_RANK
                  ? 'Rank Maximum'
                  : `Improve to Rank ${rank + 1} · ${SPELL_UPGRADE_COST} Gold`,
                upgradeEnabled,
                !known
                  ? 'Learn this spell first.'
                  : rank >= MAX_SPELL_RANK
                    ? 'This spell already reached its maximum rank.'
                    : state.player.level < spell.requiredLevel
                      ? `Requires level ${spell.requiredLevel}.`
                      : 'Not enough Gold.',
                { spellId: spell.id },
              ),
            };
          }),
        }),
  };
}

function mediaForRoom(room: Room) {
  return resolveMedia(room.mediaId ?? '/images/rooms/empty_room.webp');
}

function floorSlotActions(state: GameState, slot: DungeonFloorSlot, index: number): RoomAction[] {
  const previousBuilt = index === 0 || state.floorSlots[index - 1]!.built;
  const rankUnlocked = state.rank >= slot.requiredRank;
  const canAfford = state.dungeon.gold >= slot.cost;
  const reason = !rankUnlocked
    ? `Available at Rank ${slot.requiredRank}.`
    : !previousBuilt
      ? 'Build the previous floor first.'
      : !canAfford
        ? 'Not enough Gold.'
        : '';
  return [
    makeAction(
      'build-room',
      `${slot.cost} Gold`,
      rankUnlocked && previousBuilt && canAfford,
      reason,
    ),
  ];
}

function slaveRoomActions(state: GameState, slot: RoomSlot, index: number): RoomAction[] {
  if (!slot.built) {
    const previousBuilt = index === 0 || state.slaveRooms[index - 1]!.built;
    const canAfford = state.dungeon.gold >= slot.cost;
    const reason = !previousBuilt
      ? 'Build the previous room first.'
      : !canAfford
        ? 'Not enough Gold.'
        : '';
    return [makeAction('build-room', `${slot.cost} Gold`, previousBuilt && canAfford, reason)];
  }

  const room = getRoom(state, slot.roomId);
  const availableSlave = getAvailableSlave(state);
  const actions = [
    makeAction('open-room', 'Open Room', true, ''),
    makeAction(
      'assign-slave',
      'Assign Slave',
      room.occupants.length === 0 && availableSlave !== undefined,
      room.occupants.length > 0 ? 'This room is occupied.' : 'No available slaves.',
      availableSlave === undefined ? undefined : { slaveId: availableSlave.id },
    ),
    makeAction(
      'unassign-slave',
      'Unassign',
      room.occupants.some((occupant) => occupant.kind === 'slave'),
      'This room has no assigned slave.',
    ),
    makeAction(
      'train-slave',
      'Train Charm · 500 Gold',
      room.occupants.some((occupant) => occupant.kind === 'slave') && state.dungeon.gold >= 500n,
      !room.occupants.some((occupant) => occupant.kind === 'slave') ? 'Assign a slave first.' : 'Not enough Gold.',
      { stat: 'charm' },
    ),
    makeAction(
      'train-slave-lust',
      `Train Lust · ${SLAVE_LUST_TRAIN_COST} Gold`,
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        if (occupant?.kind !== 'slave') {
          return false;
        }
        const slave = state.dungeon.slaves.get(occupant.slaveId);
        return (
          slave !== undefined &&
          slaveLustStage(slave).stage !== 'broken' &&
          state.activeRaid === null &&
          state.dungeon.gold >= SLAVE_LUST_TRAIN_COST
        );
      })(),
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        const slave = occupant?.kind === 'slave' ? state.dungeon.slaves.get(occupant.slaveId) : undefined;
        if (slave === undefined) {
          return 'Assign a slave first.';
        }
        if (slaveLustStage(slave).stage === 'broken') {
          return 'She is completely overwhelmed — let her lust cool down first.';
        }
        if (state.activeRaid !== null) {
          return 'Training is unavailable during a raid.';
        }
        return 'Not enough Gold.';
      })(),
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        return occupant?.kind === 'slave' ? { slaveId: occupant.slaveId } : undefined;
      })(),
    ),
    makeAction(
      'recover-slave',
      `Recover (${SLAVE_CARE_COST} Gold)`,
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        if (occupant?.kind !== 'slave') {
          return false;
        }
        const slave = state.dungeon.slaves.get(occupant.slaveId);
        if (slave === undefined || slave.raidEquipped !== true) {
          return false;
        }
        const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
        return state.dungeon.gold >= SLAVE_CARE_COST && (slave.raidHp ?? maxHp) < maxHp;
      })(),
      !room.occupants.some((occupant) => occupant.kind === 'slave')
        ? 'Assign a slave first.'
        : 'Only an equipped defense slave needs recovery.',
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        return occupant?.kind === 'slave' ? { slaveId: occupant.slaveId } : undefined;
      })(),
    ),
    makeAction('move-room-up', 'Move Up', state.layoutEditing && index > 0, 'Enable Edit Layout first.'),
    makeAction(
      'move-room-down',
      'Move Down',
      state.layoutEditing && index < state.slaveRooms.length - 1,
      'Enable Edit Layout first.',
    ),
  ];
  return actions;
}

const COMBAT_STYLE_LABELS: Record<string, string> = {
  physical: 'Physical',
  lust: 'Lust',
  arcane: 'Arcane',
  control: 'Control',
};

function trapSummary(trap: TrapDef): string {
  const effect =
    trap.effect === 'damage'
      ? `Damage ${trap.magnitude}`
      : trap.effect === 'lust'
        ? `Lust ${trap.magnitude}`
        : trap.effect === 'slow'
          ? `Slow ${trap.magnitude}%`
          : `Stun ${trap.magnitude}`;
  const trigger = trap.trigger === 'room_entry' ? 'triggers on room entry' : 'triggers on enemy action';
  return `${effect} · ${trigger}`;
}

function monsterSummary(monster: MonsterDef): string {
  const style = COMBAT_STYLE_LABELS[monster.combatStyle] ?? monster.combatStyle;
  const attack = Math.max(1, monster.attack);
  const lust = monster.lustAttack > 0 ? ` · Lust ${monster.lustAttack}` : '';
  return `HP ${monster.hp} · Attack ${attack}${lust} · ${style}`;
}

function floorRoomActions(state: GameState, room: Room): RoomAction[] {
  const starter = !state.setupComplete;
  const occupied = room.occupants.length > 0;
  if (starter && occupied) {
    return [makeAction('remove-occupant', 'Choose Another Room', true, '')];
  }
  const selected = starter ? starterDefenses(state) : { trap: false, monster: false };
  const hasTrap = room.occupants.some((occupant) => occupant.kind === 'trap');
  const hasMonster = room.occupants.some((occupant) => occupant.kind === 'monster');
  const availableTraps = starter
    ? (!hasTrap && !selected.trap ? traps : [])
    : (!hasTrap ? traps : []);
  const availableMonsters = starter
    ? (!hasMonster && !selected.monster ? monsters : [])
    : (!hasMonster ? monsters : []);
  const placementActions: RoomAction[] = availableTraps.map((trap) => {
    const cost = TRAP_COSTS[trap.id]!;
    return makeAction(
      'place-trap',
      starter ? `Free · ${trap.title}` : `${trap.title} · ${cost} Gold`,
      starter || state.dungeon.gold >= cost,
      starter ? '' : 'Not enough Gold.',
      {
        occupantId: trap.id,
        image: trap.image,
        description: trapSummary(trap),
      },
    );
  });
  for (const monster of availableMonsters) {
    const cost = MONSTER_COSTS[monster.id]!;
    placementActions.push(
      makeAction(
        'place-monster',
        starter ? `Free · ${monster.title}` : `${monster.title} · ${cost} Gold`,
        starter || state.dungeon.gold >= cost,
        starter ? '' : 'Not enough Gold.',
        {
          occupantId: monster.id,
          image: monster.image,
          description: monsterSummary(monster),
        },
      ),
    );
  }
  if (starter) {
    return placementActions.length === 0
      ? [makeAction('remove-occupant', 'Choose Another Room', true, '')]
      : placementActions;
  }

  const actions: RoomAction[] = [
    makeAction(
      'remove-occupant',
      'Remove Occupant',
      occupied,
      'This room is empty.',
      undefined,
      'Remove this occupant?',
    ),
    makeAction(
      'upgrade-room',
      room.tier >= 3
        ? 'Upgrade Room (3/3)'
        : `Upgrade Room (${room.tier}/3) · ${(room.tier + 1) ** 2 * 1_000} Gold`,
      room.tier < 3 && state.dungeon.gold >= BigInt((room.tier + 1) ** 2 * 1_000),
      room.tier >= 3 ? 'Maximum tier reached.' : 'Not enough Gold.',
    ),
  ];
  const trap = room.occupants.find((occupant) => occupant.kind === 'trap');
  if (trap?.kind === 'trap') {
    actions.push(
      makeAction(
        trap.armed ? 'disarm-trap' : 'arm-trap',
        trap.armed ? 'Disarm Trap' : 'Arm Trap',
        true,
        '',
      ),
    );
  }
  const postedSlave = room.occupants.find((occupant) => occupant.kind === 'slave');
  if (postedSlave?.kind === 'slave') {
    actions.push(
      makeAction(
        'recall-slave',
        'Recall Slave',
        true,
        '',
        { slaveId: postedSlave.slaveId },
      ),
    );
  } else if (hasMonster) {
    const available = getPostableSlave(state);
    actions.push(
      makeAction(
        'post-slave',
        available === undefined ? 'Post Slave' : `Post Slave · ${available.name}`,
        available !== undefined,
        available === undefined ? 'No slave is available to post here.' : '',
        available === undefined ? undefined : { slaveId: available.id },
      ),
    );
  }
  const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
  if (monster?.kind === 'monster') {
    const definition = monsters.find((item) => item.id === monster.monsterId);
    actions.push(
      makeAction(
        'train-monster',
        `Train Monster · ${MONSTER_TRAINING_COST} Gold`,
        monster.level < MAX_MONSTER_LEVEL && state.dungeon.gold >= MONSTER_TRAINING_COST,
        monster.level >= MAX_MONSTER_LEVEL ? 'Maximum level reached.' : 'Not enough Gold.',
      ),
    );
    if (definition !== undefined && monster.evolutionId === null) {
      for (const evolution of definition.evolutions) {
        actions.push(
          makeAction(
            'evolve-monster',
            `Evolve · ${evolution.title} (+${evolution.hpBonus} HP, +${evolution.attackBonus} Attack)`,
            monster.level >= evolution.requiredLevel,
            `Requires level ${evolution.requiredLevel}.`,
            { evolutionId: evolution.id, image: evolution.image },
          ),
        );
      }
    }
  }
  return [...placementActions, ...actions];
}

function toRoomDto(
  state: GameState,
  room: Room,
  category: 'slave_room' | 'dungeon_floor',
  actions: RoomAction[],
  built = true,
  cost?: bigint,
): RoomDto {
  const occupants = room.occupants.map((occupant) => roomOccupantDto(state, occupant, room.tier)!);
  const foreground = occupants.find((occupant) => occupant.image !== undefined);
  return {
    id: room.id,
    title: room.title,
    category,
    built,
    ...(cost === undefined ? {} : { cost: cost.toString() }),
    tier: room.tier,
    occupant: occupants[0] ?? null,
    occupants,
    // Occupied rooms showcase their resident instead of the generic room art.
    media: foreground?.image === undefined ? mediaForRoom(room) : resolveMedia(foreground.image),
    actions,
  };
}

export function listSlaveRoomDtos(state: GameState): RoomDto[] {
  return state.slaveRooms.map((slot, index) => {
    if (!slot.built) {
      return {
        id: slot.id,
        title: slot.title,
        category: 'slave_room',
        built: false,
        cost: slot.cost.toString(),
        occupant: null,
        occupants: [],
        media: resolveMedia('/images/rooms/unbuilt_other.webp'),
        actions: slaveRoomActions(state, slot, index),
      };
    }
    const room = getRoom(state, slot.roomId);
    return toRoomDto(
      state,
      room,
      'slave_room',
      slaveRoomActions(state, slot, index),
      true,
      slot.cost,
    );
  });
}

export function listDungeonRoomDtos(state: GameState): RoomDto[] {
  const builtRooms = state.floorRoomIds.map((id, index) => {
    const room = getRoom(state, id);
    return toRoomDto(
      state,
      room,
      'dungeon_floor',
      [
        ...floorRoomActions(state, room),
        makeAction('move-room-up', 'Move Up', state.layoutEditing && index > 0, 'Enable Edit Layout first.'),
        makeAction(
          'move-room-down',
          'Move Down',
          state.layoutEditing && index < state.floorRoomIds.length - 1,
          'Enable Edit Layout first.',
        ),
      ],
    );
  });
  const unbuiltRooms = state.floorSlots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => !slot.built)
    .map(({ slot, index }) => ({
      id: slot.roomId,
      title: slot.title,
      category: 'dungeon_floor' as const,
      built: false,
      cost: slot.cost.toString(),
      occupant: null,
      occupants: [],
      media: resolveMedia('/images/rooms/unbuilt_room.webp'),
      actions: floorSlotActions(state, slot, index),
    }));
  return [...builtRooms, ...unbuiltRooms];
}

// --- Bâtiments, matériaux et atelier (boucles de gestion) ---

const BASE_MATERIALS_CAP = 120;
const STOREROOM_CAP_PER_LEVEL = 80;
const STOREROOM_UPKEEP_DISCOUNT_PER_LEVEL = 4;
const GUARD_POST_RAIDER_HP_REDUCTION_PER_LEVEL = 4;
const BATHHOUSE_FATIGUE_RECOVERY_PER_LEVEL = 5;
const GATHER_MATERIALS_AMOUNT = 3;

export function buildingLevel(state: GameState, buildingId: string): number {
  return state.buildings.get(buildingId) ?? 0;
}

export function materialsCap(state: GameState): number {
  return BASE_MATERIALS_CAP + buildingLevel(state, 'storeroom') * STOREROOM_CAP_PER_LEVEL;
}

export function dungeonMaterials(state: GameState): number {
  return Math.max(0, state.dungeon.materials ?? 0);
}

function addMaterials(state: GameState, amount: number): void {
  state.dungeon.materials = Math.min(materialsCap(state), dungeonMaterials(state) + amount);
}

function spendMaterials(state: GameState, amount: number): void {
  if (dungeonMaterials(state) < amount) {
    throw new Error('Not enough Materials.');
  }
  state.dungeon.materials = dungeonMaterials(state) - amount;
}

/** Remise or des recettes : -5% par niveau d'atelier (max -15%). */
function craftGoldCost(state: GameState, recipe: { goldCost: number }): bigint {
  const discount = buildingLevel(state, 'workshop') * 5;
  return BigInt(Math.max(1, Math.round((recipe.goldCost * (100 - discount)) / 100)));
}

function buildingAction(
  state: GameState,
  building: (typeof BUILDING_DEFINITIONS)[number],
) {
  const level = buildingLevel(state, building.id);
  const built = level > 0;
  const nextLevel = built ? level + 1 : 1;
  const maxed = level >= building.maxLevel;
  const goldCost = BigInt(built ? building.goldCost[level] ?? 0 : building.goldCost[0] ?? 0);
  const materialCost = built ? building.materialCost[level] ?? 0 : building.materialCost[0] ?? 0;
  const affordable =
    state.dungeon.gold >= goldCost && dungeonMaterials(state) >= materialCost;
  const locked = building.id !== 'workshop' && buildingLevel(state, 'workshop') < 1;
  const disabledReason = maxed
    ? 'This building is already at its maximum level.'
    : locked
      ? 'Build the Workshop first — it anchors the rest of the dungeon.'
      : affordable
        ? ''
        : 'Not enough Gold or Materials.';
  return {
    id: built ? 'upgrade-building' : 'construct-building',
    label: maxed
      ? `Level ${level} · Max`
      : built
        ? `Upgrade to Level ${nextLevel} · ${goldCost} Gold + ${materialCost} Materials`
        : `Build · ${goldCost} Gold + ${materialCost} Materials`,
    enabled: !maxed && !locked && affordable,
    ...(disabledReason === '' ? {} : { disabledReason }),
    payload: { buildingId: building.id },
  } as DungeonAction;
}

function buildingDto(state: GameState, building: (typeof BUILDING_DEFINITIONS)[number]) {
  const level = buildingLevel(state, building.id);
  return {
    id: building.id,
    title: building.title,
    description: building.description,
    image: building.image,
    level,
    maxLevel: building.maxLevel,
    built: level > 0,
    upkeep: BigInt(building.upkeepPerLevel * Math.max(1, level)).toString(),
    effects: building.effects,
    action: buildingAction(state, building),
  };
}

export function listBuildingDtos(state: GameState) {
  return BUILDING_DEFINITIONS.map((building) => buildingDto(state, building));
}

function craftRecipeDto(state: GameState, recipe: (typeof CRAFT_RECIPES)[number]) {
  const workshopLevel = buildingLevel(state, 'workshop');
  const goldCost = craftGoldCost(state, recipe);
  const craftable =
    workshopLevel >= recipe.requiredWorkshopLevel &&
    state.dungeon.gold >= goldCost &&
    dungeonMaterials(state) >= recipe.materialCost;
  const disabledReason = workshopLevel < recipe.requiredWorkshopLevel
    ? `Requires Workshop level ${recipe.requiredWorkshopLevel}.`
    : state.dungeon.gold < goldCost
      ? 'Not enough Gold.'
      : dungeonMaterials(state) < recipe.materialCost
        ? 'Not enough Materials.'
        : '';
  return {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    image: recipe.image,
    itemId: recipe.itemId,
    goldCost: goldCost.toString(),
    materialCost: recipe.materialCost,
    requiredWorkshopLevel: recipe.requiredWorkshopLevel,
    inStock: state.itemStock[recipe.itemId] ?? 0,
    action: {
      id: 'craft-item' as DungeonActionId,
      label: `Craft · ${goldCost} Gold + ${recipe.materialCost} Materials`,
      enabled: craftable,
      ...(disabledReason === '' ? {} : { disabledReason }),
      payload: { recipeId: recipe.id },
    },
  };
}

export function listCraftRecipeDtos(state: GameState) {
  return CRAFT_RECIPES.map((recipe) => craftRecipeDto(state, recipe));
}

export function listSlaveDtos(state: GameState): SlaveDto[] {
  return [...state.dungeon.slaves.values()]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((slave) => {
      const postedRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
      const postedInFloor = postedRoom !== undefined && postedRoom.kind !== 'slave_room';
      const managementLocked = state.activeRaid !== null && !state.activeRaid.complete;
      return {
      id: slave.id,
      name: slave.name,
      roomId: slave.roomId,
      portrait: slave.portrait ?? null,
      job: slave.job,
      charm: slave.charm,
      obedience: slave.obedience,
      corruption: slave.corruption,
      fatigue: slave.fatigue,
      lust: slaveLust(slave),
      lustStage: slaveLustStageLabel(slave).toLowerCase() as 'calm' | 'horny' | 'edging' | 'broken',
      ...(slave.task === undefined ? {} : { task: slave.task }),
      ...(slave.equipment === undefined ? {} : { equipment: slave.equipment }),
      equippedItems: (slave.equipment ?? [])
        .map((id) => itemFor(id))
        .filter((item): item is NonNullable<ReturnType<typeof itemFor>> => item !== undefined)
        .map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          rarity: item.rarity,
          image: item.image,
        })),
      ...(slave.raidEquipped === undefined ? {} : { raidEquipped: slave.raidEquipped }),
      ...(slave.raidHp === undefined ? {} : { raidHp: slave.raidHp }),
      ...(slave.raidMaxHp === undefined ? {} : { raidMaxHp: slave.raidMaxHp }),
      ...(slave.charmed === undefined ? {} : { charmed: slave.charmed }),
      ...(slave.originRaiderId === undefined ? {} : { originRaiderId: slave.originRaiderId }),
      ...characterSheetDto(state, slave),
      scenes: slaveSceneDtos(state, slave),
      lustActs: Object.entries(ACT_LABELS).map(([id, title]) => ({
        id,
        title,
        action: makeDungeonAction(
          'train-slave-lust',
          `LUST · ${title}`,
          !managementLocked &&
            slave.roomId !== null &&
            slaveLustStage(slave).stage !== 'broken' &&
            state.dungeon.gold >= SLAVE_LUST_TRAIN_COST,
          managementLocked
            ? 'Training is unavailable during an invasion.'
            : slave.roomId === null
              ? 'Assign her to a room first.'
              : slaveLustStage(slave).stage === 'broken'
                ? 'She is completely overwhelmed — let her lust cool down first.'
                : 'Not enough Gold.',
          { slaveId: slave.id, act: id },
        ),
      })),
      actions: [
        makeDungeonAction(
          'toggle-slave-raid',
          slave.raidEquipped === true ? 'Remove from Defense' : 'Add to Defense',
          !managementLocked,
          managementLocked
            ? 'The defense team cannot change during an invasion.'
            : '',
          { slaveId: slave.id },
        ),
        makeDungeonAction(
          'recover-slave',
          `Recover (${SLAVE_CARE_COST} Gold)`,
          slave.raidEquipped === true &&
            !managementLocked &&
            state.dungeon.gold >= SLAVE_CARE_COST &&
            (slave.raidHp ?? slaveMaxHp(slave)) < (slave.raidMaxHp ?? slaveMaxHp(slave)),
          slave.raidEquipped !== true
            ? 'Equip this slave for defense first.'
            : managementLocked
              ? 'Recovery is not available during an invasion.'
              : state.dungeon.gold < SLAVE_CARE_COST
                ? 'Not enough Gold.'
                : 'This slave does not need recovery.',
          { slaveId: slave.id },
        ),
        makeDungeonAction(
          'train-slave-lust',
          `Train Lust · ${SLAVE_LUST_TRAIN_COST} Gold`,
          !managementLocked &&
            slave.roomId !== null &&
            slaveLustStage(slave).stage !== 'broken' &&
            state.dungeon.gold >= SLAVE_LUST_TRAIN_COST,
          managementLocked
            ? 'Training is unavailable during an invasion.'
            : slave.roomId === null
              ? 'Assign her to a room first.'
              : slaveLustStage(slave).stage === 'broken'
                ? 'She is completely overwhelmed — let her lust cool down first.'
                : 'Not enough Gold.',
          { slaveId: slave.id },
        ),
        ...(postedInFloor
          ? [
              makeDungeonAction(
                'recall-slave',
                'Recall from Post',
                !managementLocked,
                managementLocked ? 'She cannot be recalled during an invasion.' : '',
                { slaveId: slave.id },
              ),
            ]
          : []),
        ...SLAVE_TASKS[slave.job]
          .filter((task) => slave.task !== task.id)
          .map((task) =>
            makeDungeonAction(
              'assign-slave-task',
              `Task · ${task.title}`,
                !managementLocked,
                managementLocked ? 'Tasks cannot change during an invasion.' : '',
              { slaveId: slave.id, taskId: task.id },
            ),
          ),
        ...items
          .filter(
            (item) =>
              !(slave.equipment ?? []).includes(item.id) &&
              (item.craftOnly !== true || (state.itemStock[item.id] ?? 0) > 0),
          )
          .map((item) => {
            const slotsFree = (slave.equipment ?? []).length < MAX_SLAVE_EQUIPPED;
            const inStock = (state.itemStock[item.id] ?? 0) > 0;
            const affordable = inStock || state.dungeon.gold >= BigInt(item.cost);
            const label = inStock ? `Give · ${item.title} · Crafted (free)` : `Give · ${item.title} · ${item.cost} Gold`;
            return makeDungeonAction(
              'give-slave-item',
              label,
              !managementLocked && slotsFree && affordable,
              managementLocked
                ? 'Equipment cannot change during an invasion.'
                : !slotsFree
                  ? `She already wears ${MAX_SLAVE_EQUIPPED} items.`
                  : 'Not enough Gold.',
              { slaveId: slave.id, itemId: item.id, description: describeItemEffects(item.effects) },
            );
          }),
        ...(slave.equipment ?? []).map((itemId) => {
          const item = itemFor(itemId);
          return makeDungeonAction(
            'remove-slave-item',
            `Remove · ${item?.title ?? itemId}`,
            !managementLocked,
            managementLocked ? 'Equipment cannot change during an invasion.' : '',
            { slaveId: slave.id, itemId },
          );
        }),
        ...SLAVE_JOBS.map((job) =>
          makeDungeonAction(
            'assign-slave-job',
            `${SLAVE_JOB_LABELS[job]}${slave.job === job ? ' · Assigned' : ''}`,
            !managementLocked && slave.job !== job,
            managementLocked
              ? 'Duties cannot change during a raid.'
              : 'This duty is already assigned.',
            { slaveId: slave.id, job },
          ),
        ),
      ],
      };
    });
}

function ensureActionEnabled(actions: readonly RoomAction[], actionId: string): RoomAction {
  const action = actions.find((candidate) => candidate.id === actionId);
  if (action === undefined || !action.enabled) {
    throw new Error(action?.disabledReason ?? 'Action is not available.');
  }
  return action;
}

export function applyRoomAction(
  state: GameState,
  roomId: string,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
): { room?: RoomDto; dungeon: ReturnType<typeof dungeonDto> } {
  if (state.activeRaid !== null && !state.activeRaid.complete) {
    throw new Error('Room defenses cannot be changed during a raid.');
  }
  const slotIndex = state.slaveRooms.findIndex((slot) => slot.id === roomId);
  if (slotIndex >= 0) {
    const slot = state.slaveRooms[slotIndex]!;
    const currentDto = listSlaveRoomDtos(state)[slotIndex]!;
    const action = ensureActionEnabled(currentDto.actions, actionId);
    if (actionId === 'open-room') {
      return { room: currentDto, dungeon: dungeonDto(state) };
    }
    if (actionId === 'build-room') {
      const room = createRoom(
        slot.roomId,
        slot.title,
        state.dungeon.id,
        'slave_room',
        '/images/rooms/empty_cell.webp',
      );
      state.services.ledger.apply(state.dungeon, -slot.cost, `build:${slot.id}`);
      state.dungeon.rooms.set(room.id, room);
      state.dungeon.upgrades.set(`room:${room.id}`, room.tier);
      slot.built = true;
      state.dungeon.version += 1;
    } else if (actionId === 'assign-slave') {
      const slaveId = payload.slaveId ?? action.payload?.slaveId;
      if (typeof slaveId !== 'string') {
        throw new TypeError('An available slave id is required.');
      }
      state.services.assignment.assign(state.dungeon, slaveId, slot.roomId);
    } else if (actionId === 'unassign-slave') {
      const room = getRoom(state, slot.roomId);
      const occupant = room.occupants.find((item) => item.kind === 'slave');
      if (occupant?.kind !== 'slave') {
        throw new Error('This room has no assigned slave.');
      }
      state.services.assignment.unassign(state.dungeon, occupant.slaveId);
    } else if (actionId === 'train-slave') {
      const room = getRoom(state, slot.roomId);
      const occupant = room.occupants.find((item) => item.kind === 'slave');
      if (occupant?.kind !== 'slave') {
        throw new Error('Assign a slave before training.');
      }
      const stat = payload.stat ?? action.payload?.stat;
      if (stat !== 'charm' && stat !== 'obedience' && stat !== 'corruption') {
        throw new TypeError('Unknown training stat.');
      }
      state.services.training.train(state.dungeon, occupant.slaveId, stat);
    } else if (actionId === 'recover-slave') {
      applyGlobalAction(state, 'recover-slave', {
        slaveId: payload.slaveId ?? action.payload?.slaveId,
      });
      const refreshed = listSlaveRoomDtos(state)[state.slaveRooms.findIndex((item) => item.id === roomId)];
      return { room: refreshed, dungeon: dungeonDto(state) };
    } else if (actionId === 'train-slave-lust') {
      applyGlobalAction(state, 'train-slave-lust', {
        slaveId: payload.slaveId ?? action.payload?.slaveId,
      });
      const refreshed = listSlaveRoomDtos(state)[state.slaveRooms.findIndex((item) => item.id === roomId)];
      return { room: refreshed, dungeon: dungeonDto(state) };
    } else if (actionId === 'move-room-up' || actionId === 'move-room-down') {
      const targetIndex = actionId === 'move-room-up' ? slotIndex - 1 : slotIndex + 1;
      [state.slaveRooms[slotIndex], state.slaveRooms[targetIndex]] = [
        state.slaveRooms[targetIndex]!,
        state.slaveRooms[slotIndex]!,
      ];
      state.dungeon.version += 1;
    } else {
      throw new Error(`Action ${actionId} is not valid for a slave room.`);
    }
    const updatedIndex = state.slaveRooms.findIndex((item) => item.id === roomId);
    return { room: listSlaveRoomDtos(state)[updatedIndex], dungeon: dungeonDto(state) };
  }

  const floorSlotIndex = state.floorSlots.findIndex((slot) => slot.roomId === roomId);
  const floorSlot = state.floorSlots[floorSlotIndex];
  if (floorSlot !== undefined && !floorSlot.built) {
    const currentDto = listDungeonRoomDtos(state).find((item) => item.id === roomId);
    if (currentDto === undefined) {
      throw new Error(`Room ${roomId} was not found.`);
    }
    ensureActionEnabled(currentDto.actions, actionId);
    if (actionId !== 'build-room') {
      throw new Error(`Action ${actionId} is not valid for an unbuilt floor.`);
    }
    state.services.ledger.apply(state.dungeon, -floorSlot.cost, `build:${floorSlot.id}`);
    const room = createRoom(
      floorSlot.roomId,
      floorSlot.title,
      state.dungeon.id,
      'standard',
      '/images/rooms/empty_room.webp',
    );
    state.dungeon.rooms.set(room.id, room);
    state.dungeon.upgrades.set(`room:${room.id}`, room.tier);
    floorSlot.built = true;
    state.floorRoomIds.push(floorSlot.roomId);
    state.dungeon.version += 1;
    return {
      room: listDungeonRoomDtos(state).find((item) => item.id === roomId),
      dungeon: dungeonDto(state),
    };
  }

  const room = getRoom(state, roomId);
  const roomDto = listDungeonRoomDtos(state).find((item) => item.id === roomId);
  if (roomDto === undefined) {
    throw new Error(`Room ${roomId} was not found.`);
  }
  const action = ensureActionEnabled(roomDto.actions, actionId);
  if (actionId === 'place-trap') {
    const trapId = payload.occupantId ?? action.payload?.occupantId;
    const definition = traps.find((item) => item.id === trapId);
    if (definition === undefined) {
      throw new Error('Unknown trap.');
    }
    if (state.setupComplete) {
      state.services.ledger.apply(
        state.dungeon,
        -TRAP_COSTS[definition.id]!,
        `purchase-trap:${definition.id}`,
      );
    }
    const occupant: Occupant = {
      kind: 'trap',
      id: state.nextId(),
      trapId: definition.id,
      armed: true,
      damage: definition.effect === 'damage' ? Math.round(definition.magnitude) : 6,
      trigger: definition.trigger,
      delayTicks: definition.delayTicks,
      cooldownTicks: definition.cooldownTicks,
      cooldownUntilTick: 0,
      effect: definition.effect,
      magnitude: definition.magnitude,
      durationTicks: definition.durationTicks,
      lastTriggeredRaiderId: null,
    };
    state.services.placement.place(state.dungeon, roomId, occupant);
    room.kind = 'trap_room';
  } else if (actionId === 'place-monster') {
    const monsterId = payload.occupantId ?? action.payload?.occupantId;
    const definition = monsters.find((item) => item.id === monsterId);
    if (definition === undefined) {
      throw new Error('Unknown monster.');
    }
    if (state.setupComplete) {
      state.services.ledger.apply(
        state.dungeon,
        -MONSTER_COSTS[definition.id]!,
        `purchase-monster:${definition.id}`,
      );
    }
    const occupant: Occupant = {
      kind: 'monster',
      id: state.nextId(),
      monsterId: definition.id,
      level: 1,
      experience: 0,
      evolutionId: null,
      hp: definition.hp,
      maxHp: definition.hp,
      attack: Math.max(1, definition.attack),
      effects: [],
    };
    state.services.placement.place(state.dungeon, roomId, occupant);
    if (!room.occupants.some((item) => item.kind === 'trap')) {
      room.kind = 'monster_den';
    }
  } else if (actionId === 'remove-occupant') {
    state.services.placement.remove(state.dungeon, roomId);
    if (room.kind !== 'slave_room') {
      room.kind = 'standard';
    }
  } else if (actionId === 'arm-trap' || actionId === 'disarm-trap') {
    const trap = room.occupants.find((occupant) => occupant.kind === 'trap');
    if (trap?.kind !== 'trap') {
      throw new Error('This room has no trap.');
    }
    trap.armed = actionId === 'arm-trap';
    state.dungeon.version += 1;
  } else if (actionId === 'train-monster') {
    const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
    if (monster?.kind !== 'monster') {
      throw new Error('This room has no monster to train.');
    }
    state.services.ledger.apply(state.dungeon, -MONSTER_TRAINING_COST, 'train-monster');
    monster.experience += MONSTER_EXPERIENCE_PER_TRAINING;
    if (monster.experience >= MONSTER_EXPERIENCE_TO_LEVEL && monster.level < MAX_MONSTER_LEVEL) {
      monster.level += 1;
      monster.experience -= MONSTER_EXPERIENCE_TO_LEVEL;
      monster.maxHp = (monster.maxHp ?? monster.hp) + 5;
      monster.hp += 5;
      monster.attack += 1;
    }
    state.dungeon.version += 1;
  } else if (actionId === 'evolve-monster') {
    const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
    if (monster?.kind !== 'monster') {
      throw new Error('This room has no monster to evolve.');
    }
    const definition = monsters.find((item) => item.id === monster.monsterId);
    const evolutionId = payload.evolutionId ?? action.payload?.evolutionId;
    const evolution = definition?.evolutions.find((item) => item.id === evolutionId);
    if (evolution === undefined || monster.level < evolution.requiredLevel) {
      throw new Error('This evolution is not available yet.');
    }
    if (monster.evolutionId !== null) {
      throw new Error('This monster has already evolved.');
    }
    monster.evolutionId = evolution.id;
    monster.maxHp = (monster.maxHp ?? Math.max(monster.hp, definition?.hp ?? 0)) + evolution.hpBonus;
    monster.hp += evolution.hpBonus;
    monster.attack += evolution.attackBonus;
    state.dungeon.version += 1;
  } else if (actionId === 'upgrade-room') {
    room.tier = state.services.upgrade.upgrade(state.dungeon, `room:${room.id}`);
  } else if (actionId === 'post-slave') {
    const slaveId = payload.slaveId ?? action.payload?.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const currentRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
    if (currentRoom !== undefined && currentRoom.kind !== 'slave_room') {
      throw new Error('This slave is already posted in another dungeon floor.');
    }
    if (currentRoom !== undefined) {
      currentRoom.occupants = currentRoom.occupants.filter(
        (occupant) => !(occupant.kind === 'slave' && occupant.slaveId === slaveId),
      );
    }
    room.occupants.push({ kind: 'slave', id: state.nextId(), slaveId });
    slave.roomId = roomId;
    state.dungeon.version += 1;
  } else if (actionId === 'recall-slave') {
    const occupant = room.occupants.find((item) => item.kind === 'slave');
    if (occupant?.kind !== 'slave') {
      throw new Error('No slave is posted in this room.');
    }
    const slave = state.dungeon.slaves.get(occupant.slaveId);
    room.occupants = room.occupants.filter((item) => item !== occupant);
    if (slave !== undefined) {
      slave.roomId = null;
    }
    state.dungeon.version += 1;
  } else if (actionId === 'move-room-up' || actionId === 'move-room-down') {
    const index = state.floorRoomIds.indexOf(roomId);
    const targetIndex = actionId === 'move-room-up' ? index - 1 : index + 1;
    [state.floorRoomIds[index], state.floorRoomIds[targetIndex]] = [
      state.floorRoomIds[targetIndex]!,
      state.floorRoomIds[index]!,
    ];
    state.dungeon.version += 1;
  } else {
    throw new Error(`Action ${actionId} is not valid for a dungeon floor.`);
  }

  return {
    room: listDungeonRoomDtos(state).find((item) => item.id === roomId),
    dungeon: dungeonDto(state),
  };
}

function slaveLevel(slave: Slave): number {
  return slave.level ?? 1;
}

function slaveExperience(slave: Slave): number {
  return slave.experience ?? 0;
}

function slaveTrainingPoints(slave: Slave): number {
  return slave.trainingPoints ?? 0;
}

function slaveCharacterStats(slave: Slave): Partial<Record<CharacterStatId, number>> {
  const stats: Partial<Record<CharacterStatId, number>> = {};
  for (const definition of characterStats) {
    const value = slave.stats[definition.id];
    if (typeof value === 'number' && value > 0) {
      stats[definition.id] = value;
    }
  }
  return stats;
}

function slaveEffectPercent(slave: Slave, key: CharacterEffectKey): number {
  return resolveEffectValue(key, {
    traits: slave.physicalTraits ?? [],
    skills: slave.skills ?? {},
    stats: slaveCharacterStats(slave),
  });
}

function slaveLust(slave: Slave): number {
  return slave.lust ?? 0;
}

function slaveLustStage(slave: Slave): Lust {
  return Lust.of(slaveLust(slave), 100);
}

function slaveLustStageLabel(slave: Slave): string {
  const stage = slaveLustStage(slave).stage;
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}

function slaveEquipmentEffects(slave: Slave): ItemEffects {
  const totals: ItemEffects = {};
  for (const itemId of slave.equipment ?? []) {
    const item = itemFor(itemId);
    if (item === undefined) {
      continue;
    }
    for (const [key, value] of Object.entries(item.effects)) {
      const effectKey = key as keyof ItemEffects;
      totals[effectKey] = (totals[effectKey] ?? 0) + value;
    }
  }
  return totals;
}

function slaveEffectiveCharm(slave: Slave): number {
  return slave.charm + (slaveEquipmentEffects(slave).charm ?? 0);
}

function slaveIncomePercent(slave: Slave): number {
  return (
    slaveEffectPercent(slave, 'incomePercent') +
    (slaveEquipmentEffects(slave).incomePercent ?? 0)
  );
}

function slaveFatigueRecoveryPercent(slave: Slave): number {
  return (
    slaveEffectPercent(slave, 'fatigueRecoveryPercent') +
    (slaveEquipmentEffects(slave).fatigueRecoveryPercent ?? 0)
  );
}

function addSlaveExperience(slave: Slave, amount: number): number {
  let levelsGained = 0;
  slave.experience = slaveExperience(slave) + amount;
  while (
    slaveLevel(slave) < MAX_CHARACTER_LEVEL &&
    slave.experience >= characterExperienceToNextLevel(slaveLevel(slave))
  ) {
    slave.experience -= characterExperienceToNextLevel(slaveLevel(slave));
    slave.level = slaveLevel(slave) + 1;
    slave.trainingPoints = slaveTrainingPoints(slave) + TRAINING_POINTS_PER_LEVEL;
    levelsGained += 1;
  }
  return levelsGained;
}

function characterTraitDto(traitId: string) {
  const definition = physicalTraits.find((trait) => trait.id === traitId);
  if (definition === undefined) {
    return null;
  }
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    effectSummary: describeEffects(definition.effects),
  };
}

function characterPreferenceDto(preferenceId: string, kind: PreferenceDef['kind']) {
  const definition = preferences.find(
    (preference) => preference.id === preferenceId && preference.kind === kind,
  );
  if (definition === undefined) {
    return null;
  }
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    kind: definition.kind,
  };
}

function characterSkillDtos(state: GameState, slave: Slave) {
  return characterSkills.map((definition) => {
    const rank = slave.skills?.[definition.id] ?? 0;
    const level = slaveLevel(slave);
    const nextRank = rank + 1;
    const trainable =
      state.activeRaid === null &&
      rank < definition.maxRank &&
      level >= definition.requiredLevel &&
      slaveTrainingPoints(slave) >= nextRank &&
      state.dungeon.gold >= SLAVE_SKILL_TRAIN_COST * BigInt(nextRank);
    return {
      id: definition.id,
      title: definition.title,
      description: definition.description,
      kind: definition.kind,
      rank,
      maxRank: definition.maxRank,
      requiredLevel: definition.requiredLevel,
      effectSummary: describeEffects(definition.effects),
      trainAction: trainable
        ? makeDungeonAction(
            'train-slave-skill',
            rank === 0 ? `Train · ${definition.title}` : `Upgrade · Rank ${nextRank}`,
            true,
            '',
            { slaveId: slave.id, skillId: definition.id },
          )
        : makeDungeonAction(
            'train-slave-skill',
            rank === 0 ? `Train · ${definition.title}` : `Upgrade · Rank ${nextRank}`,
            false,
            state.activeRaid !== null
              ? 'Training is unavailable during a raid.'
              : rank >= definition.maxRank
                ? 'This skill is already mastered.'
                : level < definition.requiredLevel
                  ? `Requires slave level ${definition.requiredLevel}.`
                  : slaveTrainingPoints(slave) < nextRank
                    ? `Requires ${nextRank} Training Points.`
                    : 'Not enough Gold.',
            { slaveId: slave.id, skillId: definition.id },
          ),
    };
  });
}

function slaveSceneDtos(state: GameState, slave: Slave) {
  return characterScenes.map((scene) => {
    const enabled =
      state.activeRaid === null && slave.fatigue + SCENE_FATIGUE_COST <= SCENE_MAX_FATIGUE;
    return {
      id: scene.id,
      title: scene.title,
      description: scene.description,
      tags: [...scene.tags],
      image: scene.image,
      action: makeDungeonAction(
        'hold-scene',
        `Hold · ${scene.title}`,
        enabled,
        state.activeRaid !== null
          ? 'Scenes cannot be held during a raid.'
          : 'She is too exhausted for a scene right now.',
        { slaveId: slave.id, sceneId: scene.id },
      ),
    };
  });
}

function characterStatTrainingDtos(state: GameState, slave: Slave) {
  return characterStats.map((definition) => {
    const value = slave.stats[definition.id] ?? 0;
    const trainable =
      state.activeRaid === null &&
      value < MAX_CHARACTER_STAT &&
      slaveTrainingPoints(slave) >= 1;
    return {
      id: definition.id,
      label: definition.label,
      description: definition.description,
      value,
      max: MAX_CHARACTER_STAT,
      effectSummary: describeEffects(CHARACTER_STAT_EFFECTS[definition.id]),
      trainAction: trainable
        ? makeDungeonAction(
            'train-slave-stat',
            `Train · ${definition.label} ${value + 1}`,
            true,
            '',
            { slaveId: slave.id, stat: definition.id },
          )
        : makeDungeonAction(
            'train-slave-stat',
            `Train · ${definition.label} ${value + 1}`,
            false,
            state.activeRaid !== null
              ? 'Training is unavailable during a raid.'
              : value >= MAX_CHARACTER_STAT
                ? 'This characteristic is already at its maximum.'
                : 'Requires 1 Training Point.',
            { slaveId: slave.id, stat: definition.id },
          ),
    };
  });
}

function characterSheetDto(state: GameState, slave: Slave) {
  const archetype = archetypes.find((item) => item.id === slave.archetypeId);
  return {
    archetype: archetype?.title ?? null,
    level: slaveLevel(slave),
    experience: slaveExperience(slave),
    experienceToNextLevel: characterExperienceToNextLevel(slaveLevel(slave)),
    trainingPoints: slaveTrainingPoints(slave),
    stats: { ...slave.stats },
    statTrainings: characterStatTrainingDtos(state, slave),
    physicalTraits: (slave.physicalTraits ?? []).flatMap((traitId) => {
      const dto = characterTraitDto(traitId);
      return dto === null ? [] : [dto];
    }),
    kinks: (slave.kinks ?? []).flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'kink');
      return dto === null ? [] : [dto];
    }),
    turnOffs: (slave.turnOffs ?? []).flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'turn-off');
      return dto === null ? [] : [dto];
    }),
    skills: characterSkillDtos(state, slave),
  };
}

function raiderCharacterSheetDto(profileId: string, raiderLevel: number, playerLevel: number) {
  const sheet = raiderSheetFor(profileId);
  if (sheet === undefined) {
    throw new Error(`No character sheet is defined for raider profile ${profileId}.`);
  }
  const level = Math.min(
    sheet.level,
    raiderLevel,
    maxRaiderLevel(playerLevel, MAX_PLAYER_LEVEL),
  );
  const archetype = archetypes.find((item) => item.id === sheet.archetypeId);
  return {
    archetype: archetype?.title ?? null,
    level,
    experience: sheet.experience,
    experienceToNextLevel: characterExperienceToNextLevel(level),
    trainingPoints: 0,
    stats: { ...sheet.stats },
    statTrainings: [],
    physicalTraits: sheet.physicalTraits.flatMap((traitId) => {
      const dto = characterTraitDto(traitId);
      return dto === null ? [] : [dto];
    }),
    kinks: sheet.kinks.flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'kink');
      return dto === null ? [] : [dto];
    }),
    turnOffs: sheet.turnOffs.flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'turn-off');
      return dto === null ? [] : [dto];
    }),
    skills: Object.entries(sheet.skills).flatMap(([skillId, rank]) => {
      const definition = characterSkillFor(skillId);
      if (definition === undefined) {
        return [];
      }
      return [
        {
          id: definition.id,
          title: definition.title,
          description: definition.description,
          kind: definition.kind,
          rank,
          maxRank: definition.maxRank,
          requiredLevel: definition.requiredLevel,
          effectSummary: describeEffects(definition.effects),
          trainAction: null,
        },
      ];
    }),
  };
}

function createCapturedSlave(state: GameState, active: ActiveRaid): Slave {
  const sheet: RaiderSheetDef | undefined = raiderSheetFor(active.raiderProfileId);
  if (sheet === undefined) {
    throw new Error(`No character sheet is defined for raider profile ${active.raiderProfileId}.`);
  }
  const profile = raiderProfiles.find((item) => item.id === active.raiderProfileId);
  const raider = active.raid.raider;
  return {
    id: state.nextId(),
    dungeonId: state.dungeon.id,
    roomId: null,
    name: raider.name ?? `Captured Raider ${active.raiderIndex + 1}`,
    charm: 40,
    obedience: 30,
    corruption: 0,
    fatigue: 35,
    job: 'idle',
    assignedAt: null,
    stats: { ...sheet.stats },
    charmed: raider.lust >= raider.maxLust,
    originRaiderId: raider.id ?? active.pendingCapture?.id,
    portrait: profile?.image ?? null,
    archetypeId: sheet.archetypeId,
    level: Math.min(
      sheet.level,
      active.raiderLevel,
      maxRaiderLevel(state.player.level, MAX_PLAYER_LEVEL),
    ),
    experience: sheet.experience,
    trainingPoints: Math.max(0, active.raiderLevel - sheet.level),
    physicalTraits: [...sheet.physicalTraits],
    kinks: [...sheet.kinks],
    turnOffs: [...sheet.turnOffs],
    skills: { ...sheet.skills },
  };
}

function emitRaidEvent(
  state: GameState,
  active: ActiveRaid,
  eventType: string,
  payload: Readonly<Record<string, string | number | boolean>>,
): void {
  const raider = active.raid.raider;
  active.world.dispatch({
    type: 'EMIT_EVENT',
    eventType,
    payload: {
      ...payload,
      ...(raider.id === undefined ? {} : { raiderId: raider.id }),
      ...(raider.name === undefined ? {} : { raiderName: raider.name }),
      ...(raider.image === undefined ? {} : { raiderImage: raider.image }),
    },
  });
  state.raidEvents.set(active.id, [...active.world.events]);
}

function identifyRaider(active: ActiveRaid, profileIndex: number, levelBonus: number): void {
  const number = active.raiderIndex + 1;
  const profile = raiderProfiles[profileIndex];
  if (profile === undefined) {
    throw new Error(`Unknown raider profile at index ${profileIndex}.`);
  }
  const sheet = raiderSheetFor(profile.id);
  const combat = sheet === undefined ? undefined : characterStatCombatBonuses(sheet.stats);
  active.raiderProfileId = profile.id;
  active.raid.raider.id = `${active.id}-raider-${number}`;
  active.raid.raider.name = `${profile.title} ${number}`;
  active.raid.raider.image = profile.image;
  active.raid.raider.damage = profile.damage + (combat?.damage ?? 0) + levelBonus;
  active.raid.raider.traits = [...profile.traits];
  active.raid.raider.resistances = {
    damage: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.damage + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
    lust: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.lust + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
    control: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.control + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
  };
}

function createRaider(state: GameState, active: ActiveRaid): void {
  active.rng.next();
  const profileIndex = active.raiderProfileIndexes[active.raiderIndex];
  const profile = raiderProfiles[profileIndex];
  if (profile === undefined) {
    throw new Error(`Unknown planned raider profile at index ${profileIndex}.`);
  }
  const maxLevel = maxRaiderLevel(state.player.level, MAX_PLAYER_LEVEL);
  const levelBonus = active.raiderLevels[active.raiderIndex] ?? 0;
  active.raiderLevel = Math.max(1, Math.min(maxLevel, 1 + levelBonus));
  const healthVariancePercent = 90 + Math.floor(active.rng.next() * 21);
  const guardPostReduction = buildingLevel(state, 'guard-post') * GUARD_POST_RAIDER_HP_REDUCTION_PER_LEVEL;
  const hp = Math.floor(
    profile.hp * (100 + (active.raiderLevel - 1) * 10) * healthVariancePercent *
      active.raiderHealthPercent * (100 - guardPostReduction) / 100_000_000,
  );
  active.raid = createRaidState(state.floorRoomIds, hp, state.player.name);
  active.raid.demonAlly = active.demonAlly;
  active.raid.allies = active.allies;
  identifyRaider(active, profileIndex, levelBonus);
  active.raid.spells = spells.filter((spell) => state.preparedSpellIds.has(spell.id));
  active.domination = null;
  active.dominationResult = null;
}

function announceRaider(state: GameState, active: ActiveRaid): void {
  emitRaidEvent(state, active, 'RAIDER_APPROACHES', {
    raider: active.raiderIndex + 1,
    raiderCount: active.raiderCount,
    level: active.raiderLevel,
    hp: active.raid.raider.hp,
    traits: active.raid.raider.traits.join(', '),
    damageResistance: active.raid.raider.resistances.damage,
    lustResistance: active.raid.raider.resistances.lust,
    controlResistance: active.raid.raider.resistances.control,
  });
}

/**
 * Image de statut de la raider : son profil quand elle est calme, puis les
 * assets du dossier correspondant à son stade de lust (horny, edging, broken).
 */
function raiderStatusImage(active: ActiveRaid, lust: number, maxLust: number): string {
  const resolved = raiderStageAsset({
    id: active.raid.raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
    classId: active.raiderProfileId,
    name: active.raid.raider.name ?? `Raider ${active.raiderIndex + 1}`,
    lust,
    maxLust,
  });
  return resolved.stage === 'calm'
    ? active.raid.raider.image ?? RAIDER_IMAGE
    : resolved.url;
}

function finishCurrentRaider(state: GameState, active: ActiveRaid): void {
  if (active.pendingCapture !== null) {
    return;
  }
  if (active.raid.raider.hp <= 0) {
    const raider = active.raid.raider;
    active.defeated += 1;
    active.pendingCapture = {
      id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: DEFEAT_IMAGE,
      level: active.raiderLevel,
      status: 'defeat',
      roomId: active.raid.enteredRoomId,
      captured: true,
      captureCause: 'health',
      capturedRoomId: null,
      captureMethod: null,
      goldReward: '0',
      experienceReward: 0,
    };
    if (!active.demonSummoned) {
      active.demonSummoned = true;
      active.demonAlly = {
        id: `${active.id}-shadow-demon`,
        name: 'Shadow Demon',
        hp: 42,
        maxHp: 42,
        attack: 14,
        roomIndex: 0,
      };
      state.pendingDemon = active.demonAlly;
      emitRaidEvent(state, active, 'DEMON_SUMMONED', {
        name: active.demonAlly.name,
        hp: active.demonAlly.hp,
        attack: active.demonAlly.attack,
      });
    }
    state.activeView = 'capture-resolution';
    emitRaidEvent(state, active, 'CAPTURE_DECISION_REQUIRED', {
      capture: 'health',
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
    return;
  }
  const isCaptured =
    active.raid.captured ||
    active.raid.raider.lust >= active.raid.raider.maxLust;
  if (isCaptured) {
    active.defeated += 1;
    const raider = active.raid.raider;
    const capturedByLust = raider.lust >= raider.maxLust;
    if (capturedByLust) {
      active.domination = Domination.forRaider({
        id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
        name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
        classId: active.raiderProfileId,
        lust: raider.lust,
        maxLust: raider.maxLust,
      });
      active.dominationResult = null;
    }
    active.pendingCapture = {
      id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: capturedByLust
        ? raiderStatusImage(active, raider.lust, raider.maxLust)
        : raider.image ?? RAIDER_IMAGE,
      level: active.raiderLevel,
      status: 'defeat',
      roomId: active.raid.enteredRoomId ?? null,
      captured: true,
      captureCause: capturedByLust ? 'lust' : 'health',
      capturedRoomId: null,
      captureMethod: null,
      goldReward: '0',
      experienceReward: 0,
    };
    state.activeView = 'capture-resolution';
    emitRaidEvent(state, active, 'CAPTURE_DECISION_REQUIRED', {
      capture: capturedByLust ? 'lust' : 'health',
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
    return;
  } else if (active.raid.reachedVault) {
    const stolen = state.dungeon.gold < 50n ? state.dungeon.gold : 50n;
    if (stolen > 0n) {
      state.services.ledger.apply(state.dungeon, -stolen, 'raid-gold-stolen');
      active.goldStolen += stolen;
    } else {
      // With no treasure left, an escaping raider can free one former raider.
      const captive = [...state.dungeon.slaves.values()]
        .filter((slave) => slave.originRaiderId !== undefined)
        .sort((left, right) => left.id.localeCompare(right.id))[0];
      if (captive !== undefined) {
        if (captive.roomId !== null) {
          const room = state.dungeon.rooms.get(captive.roomId);
          if (room !== undefined) {
            room.occupants = room.occupants.filter(
              (occupant) => occupant.kind !== 'slave' || occupant.slaveId !== captive.id,
            );
          }
        }
        state.dungeon.slaves.delete(captive.id);
        emitRaidEvent(state, active, 'RAIDER_FREED_CAPTIVE', { slaveId: captive.id, slaveName: captive.name });
      }
    }
    emitRaidEvent(state, active, 'RAID_ESCAPED', {
      raider: active.raiderIndex + 1,
      goldStolen: stolen.toString(),
    });
  } else {
    emitRaidEvent(state, active, 'RAID_ABORTED', {
      raider: active.raiderIndex + 1,
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
  }

  advanceRaider(state, active);
}

function advanceRaider(state: GameState, active: ActiveRaid): void {
  active.raiderIndex += 1;
  if (active.raiderIndex < active.raiderCount) {
    createRaider(state, active);
    state.activeView = 'raid';
    announceRaider(state, active);
    return;
  }

  state.activeView = 'raid';
  active.complete = true;
  if (
    active.day === 1 &&
    prologueNarrativeEnabled(state) &&
    !hasStoryFlag(state, 'SEEN_prologue-report')
  ) {
    setNarrativeStep(state, 'prologue-report');
  }
  const reputationChange = active.captured * 10 - (active.raiderCount - active.defeated) * 5;
  active.reputationChange = reputationChange;
  active.report = {
    id: active.id,
    day: active.day,
    raiders: active.raiderCount,
    defeated: active.defeated,
    captured: active.captured,
    kissed: active.kissed,
    enslaved: active.enslaved,
    goldStolen: active.goldStolen.toString(),
    goldEarned: active.goldEarned.toString(),
    experienceEarned: active.experienceEarned,
    reputationChange,
    roomIds: [...state.floorRoomIds],
    defeatedRaiders: [...active.defeatedRaiders],
  };
  state.raidReports.set(active.id, active.report);
  state.day += 1;
  state.player.energy = Math.min(10, state.player.energy + heroEnergyPerNight(state));
  state.player.mana = Math.min(10, state.player.mana + 1 + heroManaPerNight(state));
  state.threat = Math.max(0, Math.min(100, state.threat + active.raiderCount - active.defeated));
  // Escaped witnesses leave traces; a quiet, fully contained night lets attention cool.
  const escapedRaiders = Math.max(0, active.raiderCount - active.defeated - active.captured);
  state.searchHeat = Math.max(0, Math.min(4, state.searchHeat + escapedRaiders - (escapedRaiders === 0 ? 1 : 0)));
  state.dungeon.reputation = Math.max(0, Math.min(500, state.dungeon.reputation + reputationChange));
  state.rank = state.dungeon.reputation >= 200 ? 2 : 1;
  state.reputationGoal = state.rank === 1 ? 200 : 500;
  // A raid ends immediately once the last raider has escaped or been resolved.
  state.activeView = 'main-menu';
  state.dungeon.version += 1;
  state.raidEvents.set(active.id, [...active.world.events]);
}

function addPlayerExperience(state: GameState, amount: number): void {
  state.player.experience += amount;
  for (let levelsGained = 0; levelsGained < MAX_PLAYER_LEVEL; levelsGained += 1) {
    if (state.player.level >= MAX_PLAYER_LEVEL) {
      state.player.experience = 0;
      return;
    }
    const threshold = state.player.level * 100;
    if (state.player.experience < threshold) {
      return;
    }
    state.player.experience -= threshold;
    state.player.level += 1;
    state.player.statPoints += STAT_POINTS_PER_LEVEL;
    state.player.skillPoints += SKILL_POINTS_PER_LEVEL;
  }
}

function resolveCapture(state: GameState, choice: unknown) {
  const active = state.activeRaid;
  const pending = active?.pendingCapture;
  if (
    active === null ||
    pending === null ||
    (choice !== 'kiss' && choice !== 'enslave' && choice !== 'resurrect')
  ) {
    throw new Error('Choose a valid resolution for the captured raider.');
  }
  const baseExperienceReward = choice === 'kiss' ? 20 : choice === 'resurrect' ? 15 : 30;
  const experienceReward = Math.floor(
    baseExperienceReward * (100 + heroCaptureExperienceBonusPercent(state)) / 100,
  );
  const goldReward = choice === 'kiss' ? 75n : 0n;
  let capturedRoomId: string | null = null;
  if (choice === 'enslave') {
    const slave = createCapturedSlave(state, active);
    state.dungeon.slaves.set(slave.id, slave);
    const room = getAvailableSlaveRoom(state);
    if (room !== undefined) {
      state.services.assignment.assign(state.dungeon, slave.id, room.roomId);
      capturedRoomId = room.roomId;
    }
    active.enslaved += 1;
  } else if (choice === 'resurrect') {
    const raider = active.raid.raider;
    active.allies.push({
      ...raider,
      hp: raider.maxHp,
      lust: 0,
      statuses: [],
    });
  } else {
    active.kissed += 1;
  }
  if (goldReward > 0n) {
    state.services.ledger.apply(state.dungeon, goldReward, 'raid-capture-reward');
    active.goldEarned += goldReward;
  }
  active.captured += 1;
  active.experienceEarned += experienceReward;
  addPlayerExperience(state, experienceReward);
  const resolvedCapture: RaidDefeatedRaiderDto = {
    ...pending,
    image: DEFEAT_IMAGE,
    status: 'defeat',
    capturedRoomId,
    captureMethod: choice,
    goldReward: goldReward.toString(),
    experienceReward,
    domination: active.dominationResult,
  };
  active.defeatedRaiders.push(resolvedCapture);
  active.pendingCapture = null;
  active.domination = null;
  active.dominationResult = null;
  emitRaidEvent(state, active, 'CAPTURE_RESOLVED', {
    choice,
    gold: goldReward.toString(),
    experience: experienceReward,
    capturedRoomId: capturedRoomId ?? 'unassigned',
  });
  advanceRaider(state, active);
  if (active.complete) {
    // Keep the report in memory, but release navigation and room management.
    state.activeView = 'main-menu';
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

const MASTER_DOMINATION_ACTS: readonly DominationTag[] = Object.freeze([
  'anal',
  'vaginal',
  'oral',
  'breast',
]);

/**
 * Le maître domine la raider brisée par la LUST, dans la salle de sa capture :
 * la scène fetch les assets de la raider pour chaque tag réalisé.
 */
function performDomination(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  if (active === null || active.pendingCapture === null) {
    throw new Error('There is no captured raider to dominate.');
  }
  if (active.raid.captureCause !== 'lust' || active.domination === null) {
    throw new Error('Only a raider broken by LUST can be dominated.');
  }
  if (active.dominationResult !== null) {
    throw new Error('She has already been dominated.');
  }
  const act = payload.act;
  if (
    typeof act !== 'string' ||
    !MASTER_DOMINATION_ACTS.includes(act as DominationTag)
  ) {
    throw new Error('Choose a valid domination act.');
  }
  const result = active.domination.open({
    dominator: {
      id: `lord-${state.dungeon.id}`,
      name: state.player.name,
      kind: 'master',
    },
    outcome: 'raider-captured',
    act: act as DominationTag,
    roll: active.rng.next(),
  });
  const record = active.domination.records.at(-1);
  active.dominationResult = {
    sceneId: result.sceneId,
    tag: result.tag,
    tags: [...result.tags],
    asset: result.asset,
    assetSource: result.assetSource,
    beat: result.beat,
    acts: (record?.acts ?? []).map((act) => ({
      tag: act.tag,
      text: act.text,
      asset: act.asset,
      assetSource: act.assetSource,
    })),
  };
  emitRaidEvent(state, active, 'MASTER_DOMINATION', {
    tag: result.tag,
    asset: result.asset,
  });
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

function raidView(state: GameState): RaidViewDto {
  const active = state.activeRaid;
  if (active === null) {
    throw new Error('There is no active raid to display.');
  }
  const roomId = active.raid.enteredRoomId;
  const room = roomId === undefined ? undefined : state.dungeon.rooms.get(roomId);
  return {
    id: active.id,
    day: active.day,
    raiderNumber: Math.min(active.raiderIndex + 1, active.raiderCount),
    raiderCount: active.raiderCount,
    currentRaider: {
      id: active.raid.raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: active.raid.raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: raiderStatusImage(active, active.raid.raider.lust, active.raid.raider.maxLust),
      level: active.raiderLevel,
      damage: active.raid.raider.damage,
      mana: active.raid.raider.mana ?? 0,
      maxMana: active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0,
      traits: [...active.raid.raider.traits],
      resistances: { ...active.raid.raider.resistances },
      sheet: raiderCharacterSheetDto(active.raiderProfileId, active.raiderLevel, state.player.level),
    },
    raiderHp: active.raid.raider.hp,
    maxRaiderHp: active.raid.maxRaiderHp,
    raiderMana: active.raid.raider.mana ?? 0,
    maxRaiderMana: active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0,
    round: active.raid.round,
    playerActionUsed: active.raid.playerActionUsed,
    raiderLust: active.raid.raider.lust,
    maxRaiderLust: active.raid.raider.maxLust,
    raiderStatuses: active.raid.raider.statuses
      .filter((status) => status.endsAt > active.world.tick)
      .map((status) => ({
        id: status.id,
        magnitude: status.magnitude,
        remainingTicks: status.endsAt - active.world.tick,
      })),
    battle: battleDto(state),
    trapEncounter: active.raid.trapEncounter,
    steps: active.raid.steps,
    currentRoom:
      room === undefined
        ? null
        : {
            id: room.id,
            title: room.title,
            occupant: roomOccupantDto(state, room.occupants[0] ?? null, room.tier),
            occupants: room.occupants.map((occupant) => roomOccupantDto(state, occupant, room.tier)!),
            ...(room.occupants.find((occupant) => occupant.kind === 'monster')?.kind === 'monster'
              ? { monsterHp: room.occupants.find((occupant) => occupant.kind === 'monster')!.hp }
              : {}),
          },
    demonAlly:
      active.raid.demonAlly === null
        ? null
        : {
            name: active.raid.demonAlly.name,
            hp: active.raid.demonAlly.hp,
            maxHp: active.raid.demonAlly.maxHp,
            attack: active.raid.demonAlly.attack,
          },
    blockedReason: active.world.blocked?.reason ?? null,
    complete: active.complete,
    report:
      active.report === null
        ? null
        : {
            defeated: active.report.defeated,
            captured: active.report.captured,
            goldStolen: active.report.goldStolen,
          },
    defeatedRaiders: [...active.defeatedRaiders],
    events: [...active.world.events],
  };
}

function raidActions(state: GameState): DungeonAction[] {
  const active = state.activeRaid;
  if (active === null) {
    return [];
  }
  if (active.pendingCapture !== null) {
    const captureActions: DungeonAction[] = [];
    if (
      active.raid.captureCause === 'lust' &&
      active.domination !== null &&
      active.dominationResult === null
    ) {
      for (const act of MASTER_DOMINATION_ACTS) {
        captureActions.push(
          makeDungeonAction(
            'perform-domination',
            `Dominate · ${ACT_LABELS[act] ?? act}`,
            true,
            '',
            { act },
          ),
        );
      }
    }
    if (active.raid.captureCause !== 'lust') captureActions.push(
      makeDungeonAction('resolve-capture', 'Kiss · +75 Gold, +20 XP', true, '', { choice: 'kiss' }),
      makeDungeonAction('resolve-capture', 'Enslave · +30 XP', true, '', { choice: 'enslave' }),
    );
    if (active.raid.captureCause === 'lust') captureActions.push(
      makeDungeonAction('resolve-capture', 'Complete LUST Sequence', true, '', { choice: 'enslave' }),
    );
    if (active.raid.captureCause === 'health') {
      captureActions.push(
        makeDungeonAction(
          'resolve-capture',
          'Resurrect · +15 XP, joins your troops',
          true,
          '',
          { choice: 'resurrect' },
        ),
      );
    }
    return captureActions;
  }
  if (active.complete) {
    return [makeDungeonAction('return-to-dungeon', 'Return to Dungeon', true, '')];
  }
  if (active.world.blocked !== null) {
    return [makeDungeonAction('continue-raid', 'Continue Raid', true, '')];
  }

  const startsAtEntrance =
    active.raiderIndex === 0 &&
    active.raid.enteredRoomId === null &&
    active.raid.steps === 0;
  const roomId = active.raid.enteredRoomId;
  const room = roomId === null ? undefined : state.dungeon.rooms.get(roomId);
  const lordActive =
    active.raid.battle === null ||
    active.raid.battle.activeActorId === active.raid.battle.lord.id;
  const canTakeBonusAction = !active.raid.playerActionUsed && lordActive;
  const hasRoom = room !== undefined;
  const encounterActive = active.raid.battle !== null || active.raid.trapEncounter !== null;
  const actions = [
    makeDungeonAction(
      'advance-raid',
      startsAtEntrance ? 'Start Raid' : 'Advance Raiders',
      !encounterActive,
      'Resolve the current encounter before advancing.',
    ),
  ];
  const shadowEnabled = hasRoom && canTakeBonusAction && state.player.energy >= 1;
  actions.push(
    makeDungeonAction(
      'shadow-strike',
      'Shadow Strike · 1 Energy',
      shadowEnabled,
      !hasRoom
        ? 'Advance the raider into a room first.'
        : !canTakeBonusAction
          ? 'Your bonus action is already spent this round.'
          : 'Not enough Energy.',
    ),
  );
  for (const spell of active.raid.spells) {
    const lastCastAt = active.raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
    const coolingDown = active.world.tick - lastCastAt < spell.cooldownTicks;
    const battleDefender = active.raid.battle?.actors.find(
      (actor) => actor.side === 'dungeon' && actor.hp > 0,
    );
    const monster = room?.occupants.find((occupant) => occupant.kind === 'monster');
    const needsMonster =
      (spell.effect === 'heal' || spell.effect === 'buff') &&
      (battleDefender !== undefined
        ? spell.effect === 'heal' && battleDefender.hp >= battleDefender.maxHp
        : (monster?.kind !== 'monster' ||
          (spell.effect === 'heal' &&
            monster.hp >= (monsters.find((definition) => definition.id === monster.monsterId)?.hp ?? 0))));
    const needsManaToSteal =
      spell.manaSteal !== undefined && (active.raid.raider.mana ?? 0) <= 0;
    const enabled =
      room !== undefined &&
      state.player.mana >= spell.manaCost &&
      !coolingDown &&
      canTakeBonusAction &&
      !needsMonster &&
      !needsManaToSteal;
    const disabledReason =
      room === undefined
        ? 'Advance the raiders into a room first.'
        : state.player.mana < spell.manaCost
          ? 'Not enough Mana.'
          : coolingDown
            ? 'This spell is still on cooldown.'
            : !canTakeBonusAction
              ? 'Your bonus action is already spent this round.'
            : needsMonster
              ? 'This spell needs an injured monster in the current room.'
              : needsManaToSteal
                ? 'The raider has no Mana left to steal.'
              : '';
    actions.push(
      makeDungeonAction(
        'cast-spell',
        `${spell.title} · ${spell.manaCost} Mana`,
        enabled,
        disabledReason,
        { spellId: spell.id },
      ),
    );
  }
  if (encounterActive) {
    actions.push(makeDungeonAction('end-battle-turn', 'End Turn', true, ''));
  }
  return actions;
}

function resolveCurrentRaidStep(state: GameState): void {
  const active = state.activeRaid;
  if (
    active !== null &&
    active.pendingCapture === null &&
    active.raid.complete &&
    active.world.blocked === null
  ) {
    finishCurrentRaider(state, active);
  }
  updatePrologueNarrativeFromRaid(state);
}

function advanceRaid(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid to advance.');
  }
  if (active.pendingCapture !== null) {
    throw new Error('Resolve the captured raider before advancing the raid.');
  }
  if (active.world.blocked !== null) {
    throw new Error('Continue the paused raid before advancing.');
  }
  if (active.raid.battle !== null || active.raid.trapEncounter !== null) {
    throw new Error('Resolve the current encounter before advancing.');
  }
  active.sim.step(state.dungeon, active.raid);
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

function continueRaid(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.world.blocked === null) {
    throw new Error('The raid is not paused.');
  }
  active.world.dispatch({ type: 'CLEAR_BLOCKED' });
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

function castRaidSpell(state: GameState, spellId: unknown) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid to cast a spell in.');
  }
  if (active.raid.playerActionUsed) {
    throw new Error('You have already taken a bonus action this round.');
  }
  if (typeof spellId !== 'string') {
    throw new TypeError('A spell id is required.');
  }
  const spell = active.raid.spells.find((item) => item.id === spellId);
  if (spell === undefined) {
    throw new Error(`Unknown raid spell "${spellId}".`);
  }
  if (spell.manaSteal !== undefined && (active.raid.raider.mana ?? 0) <= 0) {
    throw new Error('The raider has no Mana left to steal.');
  }
  if (state.player.mana < spell.manaCost) {
    throw new Error('Not enough Mana.');
  }
  const manaAfterCost = state.player.mana - spell.manaCost;
  const manaStealLimit = Math.min(
    spell.manaSteal ?? 0,
    Math.max(0, 10 - manaAfterCost),
  );
  const raiderManaBefore = active.raid.raider.mana ?? 0;
  active.sim.castSpell(state.dungeon, active.raid, spellId, {
    magnitudeBonusPercent: spellMagnitudeBonusPercent(state, spellId),
    manaStealLimit,
  });
  const manaStolen = Math.max(0, raiderManaBefore - (active.raid.raider.mana ?? 0));
  state.player.mana = Math.min(10, manaAfterCost + manaStolen);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

function shadowStrike(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid for a shadow strike.');
  }
  if (active.raid.playerActionUsed) {
    throw new Error('You have already taken a bonus action this round.');
  }
  if (state.player.energy < 1) {
    throw new Error('Not enough Energy for a shadow strike.');
  }
  active.sim.shadowStrike(state.dungeon, active.raid, shadowStrikeDamage(state));
  state.player.energy -= 1;
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

export function battleDto(state: GameState): BattleDto | null {
  const active = state.activeRaid;
  if (active === null || active.raid.battle === null) {
    return null;
  }
  const battle = active.raid.battle;
  const room = state.dungeon.rooms.get(battle.roomId);
  const actors: BattleActorDto[] = battle.actors.map((actor) => ({
    id: actor.id,
    name: actor.name,
    kind: actor.kind,
    side: actor.side,
    image: actor.kind === 'raider'
      ? raiderStatusImage(active, actor.lust, actor.maxLust)
      : actor.image ?? null,
    hp: actor.hp,
    maxHp: actor.maxHp,
    mana: actor.kind === 'raider' ? active.raid.raider.mana ?? 0 : actor.mana ?? 0,
    maxMana: actor.kind === 'raider'
      ? active.raid.raider.maxMana ?? active.raid.raider.mana ?? 0
      : actor.maxMana ?? actor.mana ?? 0,
    attack: actor.attack,
    combatStyle: actor.combatStyle,
    lust: actor.lust,
    maxLust: actor.maxLust,
    resistances: { ...actor.resistances },
    statuses: actor.statuses
      .filter((status) => status.endsAt > active.world.tick)
      .map((status) => ({
        id: status.id,
        magnitude: status.magnitude,
        remainingTicks: status.endsAt - active.world.tick,
      })),
    initiative: actor.initiative,
  }));
  const raider = actors.find((actor) => actor.kind === 'raider');
  const actions: DungeonAction[] = [];
  if (battle.outcome === null && active.pendingCapture === null && !active.complete) {
    const lordActive = battle.activeActorId === battle.lord.id;
    const canAct = lordActive && !battle.playerActionUsed;
    const shadowEnabled = canAct && state.player.energy >= 1;
    actions.push(
      makeDungeonAction(
        'shadow-strike',
        'Shadow Strike · 1 Energy',
        shadowEnabled,
        !lordActive
          ? 'The Dungeon Lord is not the active combatant.'
          : !canAct
            ? 'Your action is already spent this activation.'
            : 'Not enough Energy.',
      ),
    );
    for (const spell of active.raid.spells) {
      const lastCastAt = active.raid.lastSpellAt.get(spell.id) ?? -spell.cooldownTicks;
      const coolingDown = active.world.tick - lastCastAt < spell.cooldownTicks;
      const defender = battle.actors.find(
        (actor) => actor.side === 'dungeon' && actor.hp > 0,
      );
      const needsDefender =
        (spell.effect === 'heal' || spell.effect === 'buff') &&
        (defender === undefined ||
          (spell.effect === 'heal' && defender.hp >= defender.maxHp));
      const needsManaToSteal =
        spell.manaSteal !== undefined && (active.raid.raider.mana ?? 0) <= 0;
      const enabled =
        state.player.mana >= spell.manaCost &&
        !coolingDown &&
        canAct &&
        !needsDefender &&
        !needsManaToSteal;
      const disabledReason =
        state.player.mana < spell.manaCost
          ? 'Not enough Mana.'
          : coolingDown
            ? 'This spell is still on cooldown.'
            : !canAct
              ? 'Your action is already spent this turn.'
              : needsDefender
                ? 'This spell needs a living defender in the battle.'
                : needsManaToSteal
                  ? 'The raider has no Mana left to steal.'
                : '';
      actions.push(
        makeDungeonAction(
          'cast-spell',
          `${spell.title} · ${spell.manaCost} Mana`,
          enabled,
          disabledReason,
          { spellId: spell.id },
        ),
      );
    }
    if (raider !== undefined) {
      for (const actor of battle.actors) {
        if (actor.side !== 'dungeon' || actor.hp <= 0) {
          continue;
        }
        actions.push(
          makeDungeonAction(
            'battle-command',
            `Command ${actor.name} → ${raider.name}`,
            true,
            '',
            { actorId: actor.id, targetId: raider.id },
          ),
        );
      }
    }
    actions.push(makeDungeonAction('end-battle-turn', 'End Turn', true, ''));
  }
  return {
    id: battle.id,
    roomId: battle.roomId,
    roomTitle: room?.title ?? '',
    round: battle.round,
    turnOrder: [...battle.turnOrder],
    turnIndex: battle.turnIndex,
    activeActorId: battle.activeActorId,
    lord: { id: battle.lord.id, name: battle.lord.name },
    actors,
    playerActionUsed: battle.playerActionUsed,
    violation: battle.violation === null ? null : { ...battle.violation },
    outcome: battle.outcome === null ? null : { ...battle.outcome },
    actions,
  };
}

function resolveBattleEndTurn(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active invasion.');
  }
  active.sim.endTurn(state.dungeon, active.raid);
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { battle: battleDto(state), dungeon: dungeonDto(state) };
}

function applyBattleCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active invasion.');
  }
  const actorId = payload.actorId;
  const targetId = payload.targetId;
  if (typeof actorId !== 'string' || typeof targetId !== 'string') {
    throw new TypeError('An actor id and a target id are required.');
  }
  active.sim.command(state.dungeon, active.raid, actorId, targetId);
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  return { battle: battleDto(state), dungeon: dungeonDto(state) };
}

function slaveMaxHp(slave: Slave): number {
  return 30 + 10 * (slave.level ?? 1) + 3 * (slave.stats.will ?? 0) + (slaveEquipmentEffects(slave).defenseHp ?? 0);
}

function refreshSlaveRaidVitals(slave: Slave): void {
  if (slave.raidEquipped !== true) {
    return;
  }
  const maxHp = slaveMaxHp(slave);
  const previousMax = slave.raidMaxHp ?? maxHp;
  const ratio = previousMax > 0 ? (slave.raidHp ?? previousMax) / previousMax : 1;
  slave.raidMaxHp = maxHp;
  slave.raidHp = Math.max(0, Math.min(maxHp, Math.round(maxHp * ratio)));
}

function slaveAttackPower(slave: Slave): number {
  return 4 + 2 * (slave.level ?? 1) + (slave.stats.might ?? 0);
}

function equippedSlaveAllies(state: GameState): RaidActor[] {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => slave.raidEquipped === true)
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((slave) => {
      const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
      const combat = characterStatCombatBonuses(slaveCharacterStats(slave));
      return {
        id: slave.id,
        name: slave.name,
        ...(slave.portrait === undefined || slave.portrait === null
          ? {}
          : { image: slave.portrait }),
        hp: Math.max(0, Math.min(slave.raidHp ?? maxHp, maxHp)),
        maxHp,
        damage: slaveAttackPower(slave),
        lust: 0,
        maxLust: 60 + Math.floor(slave.charm / 2),
        traits: [...(slave.physicalTraits ?? [])],
        resistances: {
          damage: Math.min(80, combat.damageResistance),
          lust: Math.min(80, combat.lustResistance + Math.floor(slave.charm / 5)),
          control: Math.min(80, combat.controlResistance + Math.floor(slave.obedience / 4)),
        },
        statuses: [],
        exp: 0,
        gold: 0n,
      };
    });
}

function startNightRaid(state: GameState): ActiveRaid {
  const id = `day-${state.day}-raid`;
  // Core starter spell, including old saves kept in a running session.
  state.knownSpellIds.add('spank');
  state.preparedSpellIds.add('spank');
  for (const slave of state.dungeon.slaves.values()) {
    if (slave.raidEquipped === true) {
      slave.raidMaxHp = slaveMaxHp(slave);
      slave.raidHp = slave.raidMaxHp;
    }
  }
  for (const roomId of state.floorRoomIds) {
    for (const occupant of getRoom(state, roomId).occupants) {
      if (occupant.kind === 'trap') {
        occupant.cooldownUntilTick = 0;
        occupant.lastTriggeredRaiderId = null;
      }
    }
  }
  const raidSeed = state.day * 7919 + state.dungeon.version;
  const rng = new SeededRandom(raidSeed);
  const world = new World({ next: state.nextId });
  const dayEvent = state.dayEvent;
  if (dayEvent === null) {
    throw new Error('A daily event must be selected before the night raid starts.');
  }
  const difficulty = DIFFICULTY_SETTINGS[state.difficulty];
  const budget = invasionThreatBudget({
    playerLevel: state.player.level,
    difficulty: state.difficulty,
    searchHeat: state.searchHeat,
    researchLevel: state.researchLevel,
  });
  if (raiderProfiles.length === 0) {
    throw new Error('No raider profiles are available to build an invasion.');
  }
  let raiderCount = Math.max(
    1,
    Math.min(
      MAX_RAIDER_GROUP_SIZE,
      1 +
        Math.floor(state.dungeon.reputation / 100) +
        Math.floor(state.threat / 35) +
        difficulty.extraRaiders,
      budget,
      raiderProfiles.length,
    ),
  );
  const raiderProfileIndexes = planRaiderProfileIndexes(raiderCount, raidSeed);
  const maxLevel = maxRaiderLevel(state.player.level, MAX_PLAYER_LEVEL);
  let raiderLevels = planRaiderLevelBonuses(raiderCount, budget, maxLevel);
  const threatInput = {
    playerLevel: state.player.level,
    difficulty: state.difficulty,
    searchHeat: state.searchHeat,
    researchLevel: state.researchLevel,
  };
  const validComposition = () => validRaiderComposition(
    raiderProfileIndexes.slice(0, raiderCount).map((profileIndex, index) => {
      const profile = raiderProfiles[profileIndex];
      if (profile === undefined) {
        throw new Error(`Unknown planned raider profile at index ${profileIndex}.`);
      }
      return {
        archetypeId: profile.id,
        level: 1 + (raiderLevels[index] ?? 0),
      };
    }),
    threatInput,
    MAX_PLAYER_LEVEL,
    raiderProfiles.map((profile) => profile.id),
  );
  while (!validComposition() && raiderCount > 1) {
    raiderCount -= 1;
    raiderLevels = planRaiderLevelBonuses(raiderCount, budget, maxLevel);
  }
  if (!validComposition()) {
    throw new Error('Could not generate a valid raider composition within the threat budget.');
  }
  const plannedThreatCost = raiderLevels.reduce((total, bonus) => total + bonus + 1, 0);
  const raiderHealthPercent = difficulty.raiderHealthPercent * dayEvent.raiderHealthPercent / 100;
  const raid = createRaidState(state.floorRoomIds);
  raid.spells = spells.filter((spell) => state.preparedSpellIds.has(spell.id));
  const active: ActiveRaid = {
    id,
    day: state.day,
    world,
    sim: new RaidSim(world, state.services.policies, rng, scenes),
    rng,
    raid,
    raiderCount,
    raiderIndex: 0,
    raiderLevels,
    raiderProfileIndexes,
    raiderLevel: 1,
    defeated: 0,
    captured: 0,
    kissed: 0,
    enslaved: 0,
    goldStolen: 0n,
    goldEarned: 0n,
    experienceEarned: 0,
    reputationChange: 0,
    defeatedRaiders: [],
    pendingCapture: null,
    domination: null,
    dominationResult: null,
    complete: false,
    report: null,
    raiderHealthPercent,
    demonAlly: state.pendingDemon,
    demonSummoned: state.pendingDemon !== null,
    raiderProfileId: '',
    allies: equippedSlaveAllies(state),
  };
  createRaider(state, active);
  state.activeRaid = active;
  state.activeView = 'raid';
  emitRaidEvent(state, active, 'RAID_STARTED', {
    day: active.day,
    raiders: raiderCount,
    difficulty: state.difficulty,
    dayEvent: dayEvent.id,
    threatBudget: budget,
    threatCost: plannedThreatCost,
    levels: raiderLevels.map((bonus) => bonus + 1).join(','),
  });
  announceRaider(state, active);
  return active;
}

export function resolveEndDay(state: GameState) {
  if (!state.setupComplete) {
    throw new Error('Choose one trap and one monster before ending the day.');
  }
  if (state.activeRaid !== null) {
    throw new Error('Finish the active raid before ending another day.');
  }
  const eventRng = new SeededRandom(state.day * 104_729 + state.dungeon.version);
  state.dayEvent = dayEvents[Math.floor(eventRng.next() * dayEvents.length)]!;
  const economy = state.services.economy.resolve(
    state.dungeon,
    heroUpkeepDiscountPercent(state) + buildingLevel(state, 'storeroom') * STOREROOM_UPKEEP_DISCOUNT_PER_LEVEL,
  );
  const bathhouseRecovery = buildingLevel(state, 'bathhouse') * BATHHOUSE_FATIGUE_RECOVERY_PER_LEVEL;
  for (const slave of state.dungeon.slaves.values()) {
    const extraRecovery = Math.round(
      (10 * (slaveFatigueRecoveryPercent(slave) + bathhouseRecovery)) / 100,
    );
    if (extraRecovery > 0) {
      slave.fatigue = Math.max(0, slave.fatigue - extraRecovery);
    }
  }
  for (const room of state.dungeon.rooms.values()) {
    for (const occupant of room.occupants) {
      if (occupant.kind !== 'monster') {
        continue;
      }
      if (occupant.maxHp !== undefined && occupant.hp < occupant.maxHp) {
        occupant.hp = occupant.maxHp;
      }
      if (occupant.effects.length > 0) {
        occupant.effects = [];
      }
    }
  }
  // Boucles quotidiennes des slaves : tâches, lust des salles de monstres, repos.
  for (const slave of state.dungeon.slaves.values()) {
    const room = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
    const assigned =
      room !== undefined &&
      room.occupants.some((occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id);
    if (!assigned) {
      continue;
    }
    if (room.kind !== 'slave_room') {
      // Postée dans une salle de monstres : les créatures s'occupent d'elle toute la nuit.
      const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
      if (monster?.kind === 'monster') {
        const definition = monsters.find((item) => item.id === monster.monsterId);
        if (definition !== undefined && definition.lustAttack > 0) {
          slave.lust = Math.min(100, slaveLust(slave) + Math.max(5, Math.round(definition.lustAttack / 2)));
          addSlaveExperience(slave, 10 + Math.round(5 * slaveLustStage(slave).multiplier));
          slave.corruption += 1;
        } else {
          // Une créature physique — nuit éprouvante.
          slave.fatigue = Math.min(100, slave.fatigue + 15);
          if (slave.raidEquipped === true && (slave.raidHp ?? 0) > 0) {
            slave.raidHp = Math.max(0, (slave.raidHp ?? 0) - 5);
          }
        }
      }
    } else {
      const task = slave.task ?? null;
      if (task === 'entertain-guests' && slave.job === 'courtesan') {
        const earned = BigInt(80 + 10 * slaveEffectiveCharm(slave));
        state.services.ledger.apply(state.dungeon, earned, `task:${slave.id}:entertain-guests`);
        addSlaveExperience(slave, 15);
        slave.lust = Math.min(100, slaveLust(slave) + 15);
        slave.fatigue = Math.min(100, slave.fatigue + 10);
      } else if (task === 'tend-creatures' && slave.job === 'caretaker') {
        for (const other of state.dungeon.rooms.values()) {
          for (const occupant of other.occupants) {
            if (occupant.kind !== 'monster') {
              continue;
            }
            if (occupant.maxHp !== undefined && occupant.hp < occupant.maxHp) {
              occupant.hp = Math.min(occupant.maxHp, occupant.hp + 10);
            }
          }
        }
        addSlaveExperience(slave, 12);
        slave.fatigue = Math.min(100, slave.fatigue + 5);
      } else if (task === 'repair-traps' && slave.job === 'maintenance') {
        for (const other of state.dungeon.rooms.values()) {
          for (const occupant of other.occupants) {
            if (occupant.kind === 'trap' && !occupant.armed) {
              occupant.armed = true;
            }
          }
        }
        addSlaveExperience(slave, 12);
        slave.fatigue = Math.min(100, slave.fatigue + 5);
      } else if (task === 'gather-materials' && slave.job === 'maintenance') {
        addMaterials(state, GATHER_MATERIALS_AMOUNT);
        addSlaveExperience(slave, 10);
        slave.fatigue = Math.min(100, slave.fatigue + 8);
      } else if (task === 'rest' && slave.job === 'idle') {
        slave.fatigue = Math.max(0, slave.fatigue - 10);
      }
      // Le lust retombe pendant la nuit, sauf si une créature s'est occupée d'elle.
      slave.lust = Math.max(0, slaveLust(slave) - 5);
    }
  }
  const slaveIncomeBonusPercent = [...state.dungeon.slaves.values()].reduce(
    (total, slave) => {
      const room = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
      const assigned =
        room?.kind === 'slave_room' &&
        room.occupants.some((occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id);
      return assigned ? total + Math.max(0, slaveIncomePercent(slave)) : total;
    },
    0,
  );
  const slaveBonusIncome = (economy.income * BigInt(slaveIncomeBonusPercent)) / 100n;
  if (slaveBonusIncome > 0n) {
    state.services.ledger.apply(state.dungeon, slaveBonusIncome, 'slave-training-income');
  }
  const eventIncome =
    (economy.income * BigInt(state.dayEvent.incomeBonusPercent)) / 100n;
  if (eventIncome > 0n) {
    state.services.ledger.apply(state.dungeon, eventIncome, `daily-event:${state.dayEvent.id}`);
  }
  // Boucles de gestion des bâtiments : production de matériaux puis entretien.
  const quarryLevel = buildingLevel(state, 'quarry');
  const workshopLevel = buildingLevel(state, 'workshop');
  const produced = quarryLevel * 4 + workshopLevel * 2;
  if (produced > 0) {
    addMaterials(state, produced);
  }
  const buildingUpkeep = BUILDING_DEFINITIONS.reduce(
    (total, building) => total + buildingLevel(state, building.id) * building.upkeepPerLevel,
    0,
  );
  // Comme l'upkeep quotidien, l'entretien des bâtiments ne peut pas rendre l'or négatif :
  // on paie ce qui est possible, le reste est impayé.
  const buildingUpkeepPaid = buildingUpkeep > 0
    ? state.dungeon.gold < BigInt(buildingUpkeep)
      ? Number(state.dungeon.gold)
      : buildingUpkeep
    : 0;
  if (buildingUpkeepPaid > 0) {
    state.services.ledger.apply(state.dungeon, -BigInt(buildingUpkeepPaid), 'building-upkeep');
  }
  state.player.mana = Math.min(10, state.player.mana + state.dayEvent.manaBonus);
  state.advanceClock();
  const active = startNightRaid(state);
  state.dungeon.version += 1;
  return {
    day: active.day,
    economy: {
      income: (economy.income + eventIncome).toString(),
      upkeep: economy.upkeep.toString(),
      upkeepPaid: economy.upkeepPaid.toString(),
      upkeepShortfall: economy.upkeepShortfall.toString(),
      balance: state.dungeon.gold.toString(),
    },
    raidId: active.id,
    report: null,
    dungeon: dungeonDto(state),
  };
}

type RaidCommand = (
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
) => ReturnType<typeof advanceRaid> | ReturnType<typeof resolveBattleEndTurn> | undefined;

const RAID_COMMANDS: Readonly<Record<string, RaidCommand>> = Object.freeze({
  'advance-raid': (state) => advanceRaid(state),
  'continue-raid': (state) => continueRaid(state),
  'cast-spell': (state, payload) => castRaidSpell(state, payload.spellId),
  'shadow-strike': (state) => shadowStrike(state),
  'end-battle-turn': (state) => resolveBattleEndTurn(state),
  'battle-command': (state, payload) => applyBattleCommand(state, payload),
  'resolve-capture': (state, payload) => resolveCapture(state, payload.choice),
  'perform-domination': (state, payload) => performDomination(state, payload),
  'return-to-dungeon': (state) => {
    if (state.activeRaid === null || !state.activeRaid.complete) {
      throw new Error('The active raid must finish before returning to the dungeon.');
    }
    state.activeRaid = null;
    state.activeView = 'main-menu';
    return undefined;
  },
});

export function applyGlobalAction(
  state: GameState,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
) {
  if (actionId === 'set-difficulty') {
    const difficulty = payload.difficulty;
    if (state.setupComplete || (difficulty !== 'casual' && difficulty !== 'normal' && difficulty !== 'brutal')) {
      throw new Error('Choose a valid difficulty before beginning the game.');
    }
    state.difficulty = difficulty;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'end-day') {
    return resolveEndDay(state);
  }
  if (actionId === 'narrative-continue') {
    const current = state.narrativeStepId === null ? undefined : PROLOGUE_STEPS[state.narrativeStepId];
    if (current === undefined) {
      throw new Error('There is no active narrative step to continue.');
    }
    if (current.next !== null) {
      setNarrativeStep(state, current.next);
    } else {
      if (current.id === 'prologue-abduction') {
        setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
      }
      state.narrativeStepId = null;
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'narrative-choice') {
    if (state.narrativeStepId !== 'prologue-choice') {
      throw new Error('This narrative step offers no choice.');
    }
    const choiceId = payload.choice;
    const step = PROLOGUE_STEPS['prologue-choice'];
    const choice = step?.choices?.find((item) => item.id === choiceId);
    if (choice === undefined) {
      throw new TypeError('An unknown narrative choice was selected.');
    }
    setStoryFlag(state, choice.flag);
    if (choice.id === 'pragmatic') {
      state.services.ledger.apply(state.dungeon, 10n, 'story-choice:pragmatic');
    } else {
      state.storyClues += 1;
    }
    setNarrativeStep(state, 'prologue-abduction');
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'skip-tutorial') {
    if (state.activeRaid !== null) {
      throw new Error('Finish the active raid before skipping the tutorial.');
    }
    setStoryFlag(state, TUTORIAL_SKIPPED_FLAG);
    setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
    state.narrativeStepId = null;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'start-game') {
    if (state.setupComplete || !hasStarterDefenses(state)) {
      throw new Error('Choose one trap and one monster in different rooms first.');
    }
    if (payload.name !== undefined || payload.classId !== undefined) {
      updateHero(state, payload);
    }
    state.setupComplete = true;
    state.activeView = 'main-menu';
    if (!hasStoryFlag(state, TUTORIAL_SKIPPED_FLAG)) {
      setStoryFlag(state, 'PROLOGUE_STARTED');
      setNarrativeStep(state, PROLOGUE_FIRST_STEP);
    }
  } else if (RAID_COMMANDS[actionId] !== undefined) {
    return RAID_COMMANDS[actionId]!(state, payload);
  } else if (state.activeRaid !== null && !state.activeRaid.complete) {
    throw new Error('Finish the active raid before using other dungeon actions.');
  } else if (!state.setupComplete) {
    throw new Error('Choose your starting trap and monster first.');
  } else if (actionId === 'edit-layout') {
    state.layoutEditing = !state.layoutEditing;
  } else if (actionId === 'set-hero') {
    updateHero(state, payload);
  } else if (actionId === 'open-hero') {
    state.activeView = 'hero';
  } else if (
    actionId === 'open-dungeon-manager' ||
    actionId === 'open-slave-rooms' ||
    actionId === 'open-amenities' ||
    actionId === 'open-buildings' ||
    actionId === 'open-town' ||
    actionId === 'open-guidebook' ||
    actionId === 'open-slave-packs' ||
    actionId === 'save-load'
  ) {
    const views: Record<string, GameView> = {
      'open-dungeon-manager': 'dungeon-manager',
      'open-hero': 'hero',
      'open-slave-rooms': 'slave-room-manager',
      'open-amenities': 'amenities',
      'open-buildings': 'buildings',
      'open-town': 'town',
      'open-guidebook': 'guidebook',
      'open-slave-packs': 'slave-packs',
      'save-load': 'save-load',
    };
    state.activeView = views[actionId]!;
    state.activeTownLocationId = null;
  } else if (actionId === 'enter-town-location') {
    const locationId = payload.locationId;
    if (typeof locationId !== 'string') {
      throw new TypeError('A town location id is required.');
    }
    const location = townDto(state).locations.find((item) => item.id === locationId);
    if (location === undefined || !location.enabled) {
      throw new Error(location?.disabledReason ?? 'Town location not found.');
    }
    state.activeView = 'town-location';
    state.activeTownLocationId = locationId;
  } else if (actionId === 'back-to-town') {
    state.activeView = 'town';
    state.activeTownLocationId = null;
  } else if (actionId === 'purchase-market-slave') {
    const offerId = payload.offerId;
    if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'slave-market') {
      throw new Error('The Slave Market is not open.');
    }
    if (typeof offerId !== 'string') {
      throw new TypeError('A market offer id is required.');
    }
    const offer = state.marketStock.find((item) => item.id === offerId);
    if (offer === undefined) {
      throw new Error('Market offer not found.');
    }
    const availableRoom = getAvailableSlaveRoom(state);
    if (availableRoom === undefined) {
      throw new Error('Build or empty a slave room before purchasing a slave.');
    }
    state.services.ledger.apply(state.dungeon, -offer.price, `market-purchase:${offer.id}`);
    state.dungeon.slaves.set(offer.id, {
      id: offer.id,
      dungeonId: state.dungeon.id,
      roomId: null,
      name: offer.name,
      charm: offer.charm,
      obedience: offer.obedience,
      corruption: offer.corruption,
      fatigue: offer.fatigue,
      job: 'idle',
      assignedAt: null,
      stats: {},
      level: 1,
      experience: 0,
      trainingPoints: 0,
      physicalTraits: [],
      kinks: [],
      turnOffs: [],
      skills: {},
    });
    state.services.assignment.assign(state.dungeon, offer.id, availableRoom.roomId);
    state.marketStock = state.marketStock.filter((item) => item.id !== offer.id);
  } else if (actionId === 'purchase-spell') {
    const spellId = payload.spellId;
    if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'arcane-emporium') {
      throw new Error('The Arcane Emporium is not open.');
    }
    if (typeof spellId !== 'string' || state.knownSpellIds.has(spellId)) {
      throw new Error('Choose an unlearned spell from the Arcane Emporium.');
    }
    const cost = SPELL_COSTS[spellId];
    const spell = spells.find((item) => item.id === spellId);
    if (cost === undefined || spell === undefined) {
      throw new Error('Spell offer not found.');
    }
    if (state.player.level < spell.requiredLevel) {
      throw new Error(`Learning this spell requires level ${spell.requiredLevel}.`);
    }
    if (state.dungeon.gold < cost) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -cost, `learn-spell:${spellId}`);
    state.knownSpellIds.add(spellId);
  } else if (actionId === 'purchase-treasure') {
    const itemId = payload.itemId;
    if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'treasure-shop') {
      throw new Error('The Treasure Shop is not open.');
    }
    if (itemId !== 'mana-phial') {
      throw new Error('Treasure offer not found.');
    }
    if (state.dungeon.gold < MANA_PHIAL_COST) {
      throw new Error('Not enough Gold.');
    }
    if (state.player.mana >= 10) {
      throw new Error('Mana is already full.');
    }
    state.services.ledger.apply(state.dungeon, -MANA_PHIAL_COST, 'purchase:mana-phial');
    state.player.mana = Math.min(10, state.player.mana + 2);
  } else if (actionId === 'toggle-prepared-spell') {
    const spellId = payload.spellId;
    if (state.activeView !== 'amenity-room' || state.activeAmenityId !== 'player-quarters') {
      throw new Error('Open Loki’s Quarters to prepare spells.');
    }
    if (typeof spellId !== 'string' || !state.knownSpellIds.has(spellId)) {
      throw new Error('Only learned spells can be prepared.');
    }
    if (state.preparedSpellIds.has(spellId)) {
      if (state.preparedSpellIds.size <= 1) {
        throw new Error('Keep at least one spell prepared.');
      }
      state.preparedSpellIds.delete(spellId);
    } else {
      if (state.preparedSpellIds.size >= heroPreparedSpellLimit(state)) {
        throw new Error(`Prepare no more than ${heroPreparedSpellLimit(state)} spells.`);
      }
      state.preparedSpellIds.add(spellId);
    }
  } else if (actionId === 'allocate-stat') {
    const stat = payload.stat;
    if (typeof stat !== 'string' || !PRIMARY_STAT_IDS.includes(stat as HeroStatId)) {
      throw new TypeError('Choose a valid stat to improve.');
    }
    if (state.player.statPoints < 1) {
      throw new Error('No Stat Points are available. Level up to gain more.');
    }
    const statId = stat as HeroStatId;
    if (state.player.stats[statId] >= PRIMARY_STAT_CREATION_MAX && state.player.level === 1) {
      throw new Error(`Creation values cannot exceed ${PRIMARY_STAT_CREATION_MAX}.`);
    }
    state.player.stats[statId] += 1;
    state.player.statPoints -= 1;
  } else if (actionId === 'unlock-skill' || actionId === 'upgrade-skill') {
    const skillId = payload.skillId;
    if (typeof skillId !== 'string' || skillById(skillId) === undefined) {
      throw new TypeError('Choose a valid skill.');
    }
    const skill = skillById(skillId)!;
    const rank = state.player.skills[skillId] ?? 0;
    if (actionId === 'unlock-skill') {
      if (rank >= 1) {
        throw new Error('This skill is already unlocked.');
      }
      if (!skillAvailableForHero(state, skillId)) {
        throw new Error(
          skill.classId !== 'any' && skill.classId !== state.player.classId
            ? `Requires the ${heroClassFor(skill.classId as HeroClassId).title} class.`
            : `Requires level ${skill.requiredLevel}.`,
        );
      }
      if (state.player.skillPoints < 1) {
        throw new Error('No Skill Points are available. Level up to gain more.');
      }
      state.player.skills[skillId] = 1;
      state.player.skillPoints -= 1;
    } else {
      if (rank < 1) {
        throw new Error('Unlock this skill before improving it.');
      }
      if (rank >= skill.maxRank) {
        throw new Error('This skill already reached its maximum rank.');
      }
      if (state.player.skillPoints < 1) {
        throw new Error('No Skill Points are available. Level up to gain more.');
      }
      state.player.skills[skillId] = rank + 1;
      state.player.skillPoints -= 1;
    }
  } else if (actionId === 'equip-skill' || actionId === 'unequip-skill') {
    const skillId = payload.skillId;
    const skill = typeof skillId === 'string' ? skillById(skillId) : undefined;
    if (skill === undefined || (state.player.skills[skillId] ?? 0) < 1) {
      throw new Error('Only unlocked skills can be equipped.');
    }
    if (actionId === 'equip-skill') {
      if (skill.classId !== 'any' && skill.classId !== state.player.classId) {
        throw new Error(`Requires the ${heroClassFor(skill.classId).title} class.`);
      }
      if (state.player.equippedSkillIds.includes(skillId)) {
        throw new Error('This skill is already equipped.');
      }
      if (state.player.equippedSkillIds.length >= MAX_EQUIPPED_SKILLS) {
        throw new Error(`Equip no more than ${MAX_EQUIPPED_SKILLS} skills.`);
      }
      state.player.equippedSkillIds.push(skillId);
    } else {
      state.player.equippedSkillIds = state.player.equippedSkillIds.filter((id) => id !== skillId);
    }
  } else if (actionId === 'equip-equipment' || actionId === 'unequip-equipment') {
    const equipmentId = payload.equipmentId;
    const item = typeof equipmentId === 'string' ? equipmentById(equipmentId) : undefined;
    if (item === undefined) {
      throw new TypeError('Choose valid equipment.');
    }
    if (actionId === 'equip-equipment') {
      if (item.classId !== state.player.classId) {
        throw new Error(`Requires the ${heroClassFor(item.classId).title} class.`);
      }
      state.player.equippedEquipmentId = item.id;
    } else {
      if (state.player.equippedEquipmentId !== item.id) {
        throw new Error('This equipment is not currently equipped.');
      }
      state.player.equippedEquipmentId = null;
    }
  } else if (actionId === 'set-portrait') {
    const portraitId = payload.portraitId;
    if (typeof portraitId !== 'string' || portraitById(portraitId) === undefined) {
      throw new TypeError('Choose a valid portrait.');
    }
    state.player.portraitId = portraitId;
    state.player.customPortraitUrl = null;
  } else if (actionId === 'upgrade-spell') {
    const spellId = payload.spellId;
    if (typeof spellId !== 'string' || !state.knownSpellIds.has(spellId)) {
      throw new Error('Only learned spells can be improved.');
    }
    const spell = spells.find((item) => item.id === spellId);
    if (spell === undefined) {
      throw new Error('Spell offer not found.');
    }
    const rank = spellRankFor(state, spellId);
    if (rank >= MAX_SPELL_RANK) {
      throw new Error('This spell already reached its maximum rank.');
    }
    if (state.player.level < spell.requiredLevel) {
      throw new Error(`Improving this spell requires level ${spell.requiredLevel}.`);
    }
    if (state.dungeon.gold < SPELL_UPGRADE_COST) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -SPELL_UPGRADE_COST, `upgrade-spell:${spellId}`);
    state.player.spellRanks[spellId] = rank + 1;
  } else if (actionId === 'assign-slave-job') {
    const slaveId = payload.slaveId;
    const job = payload.job;
    if (
      typeof slaveId !== 'string' ||
      (job !== 'idle' && job !== 'courtesan' && job !== 'caretaker' && job !== 'maintenance')
    ) {
      throw new TypeError('A valid slave and duty are required.');
    }
    state.services.jobs.assign(state.dungeon, slaveId, job);
  } else if (actionId === 'toggle-slave-raid') {
    const slaveId = payload.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('The defense team cannot change during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    slave.raidEquipped = slave.raidEquipped !== true;
    if (slave.raidEquipped) {
      slave.raidMaxHp = slaveMaxHp(slave);
      slave.raidHp = slave.raidMaxHp;
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'recover-slave') {
    const slaveId = payload.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Recovery is not available during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
    if (slave.raidEquipped !== true) {
      throw new Error('Equip this slave for defense before caring for her.');
    }
    if ((slave.raidHp ?? maxHp) >= maxHp) {
      throw new Error('This slave does not need recovery.');
    }
    if (state.dungeon.gold < SLAVE_CARE_COST) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -SLAVE_CARE_COST, `recover-slave:${slave.id}`);
    slave.raidMaxHp = maxHp;
    slave.raidHp = maxHp;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'train-slave-lust') {
    const slaveId = payload.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    if (state.activeRaid !== null && !state.activeRaid.complete) {
      throw new Error('Training is unavailable during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    if (slave.roomId === null) {
      throw new Error('Assign this slave to a room before training her.');
    }
    if (state.dungeon.gold < SLAVE_LUST_TRAIN_COST) {
      throw new Error('Not enough Gold.');
    }
    if (slaveLustStage(slave).stage === 'broken') {
      throw new Error('She is completely overwhelmed — let her lust cool down first.');
    }
    state.services.ledger.apply(state.dungeon, -SLAVE_LUST_TRAIN_COST, `train-slave-lust:${slave.id}`);
    const stage = slaveLustStage(slave);
    const lustGainMultiplier = 1 + (slaveEquipmentEffects(slave).lustGainPercent ?? 0) / 100;
    const resistance = Math.min(60, slave.obedience * 2);
    const applied = stage.adjust(SLAVE_LUST_TRAIN_AMOUNT * lustGainMultiplier, resistance);
    slave.lust = Math.min(100, slaveLust(slave) + applied);
    const newStage = slaveLustStage(slave);
    addSlaveExperience(slave, Math.round(SLAVE_LUST_TRAIN_XP * newStage.multiplier));
    if (newStage.stage === 'horny' || newStage.stage === 'edging') {
      slave.charm += 1;
    }
    if (newStage.stage === 'edging' || newStage.stage === 'broken') {
      slave.corruption += 1;
    }
    if (newStage.stage === 'broken') {
      slave.obedience = Math.max(0, slave.obedience - 1);
      slave.fatigue = Math.min(100, slave.fatigue + 15);
    } else {
      slave.fatigue = Math.min(100, slave.fatigue + 10);
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'assign-slave-task') {
    const slaveId = payload.slaveId;
    const taskId = payload.taskId;
    if (typeof slaveId !== 'string' || typeof taskId !== 'string') {
      throw new TypeError('A slave and a task are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Tasks cannot change during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const task = SLAVE_TASKS[slave.job].find((item) => item.id === taskId);
    if (task === undefined) {
      throw new Error('This task does not match her current duty.');
    }
    slave.task = taskId;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'give-slave-item') {
    const slaveId = payload.slaveId;
    const itemId = payload.itemId;
    if (typeof slaveId !== 'string' || typeof itemId !== 'string') {
      throw new TypeError('A slave and an item are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Equipment cannot change during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const item = itemFor(itemId);
    if (item === undefined) {
      throw new Error('Unknown item.');
    }
    const equipment = slave.equipment ?? [];
    if (equipment.includes(itemId)) {
      throw new Error('This slave already wears this item.');
    }
    if (equipment.length >= MAX_SLAVE_EQUIPPED) {
      throw new Error(`A slave can wear at most ${MAX_SLAVE_EQUIPPED} items.`);
    }
    // Un exemplaire fabriqué à l'atelier est consommé d'abord, gratuitement.
    if ((state.itemStock[itemId] ?? 0) > 0) {
      state.itemStock[itemId] = (state.itemStock[itemId] ?? 0) - 1;
    } else {
      if (item.craftOnly === true) {
        throw new Error('This item can only be crafted in the Workshop.');
      }
      if (state.dungeon.gold < BigInt(item.cost)) {
        throw new Error('Not enough Gold.');
      }
      state.services.ledger.apply(state.dungeon, -BigInt(item.cost), `give-item:${slave.id}:${itemId}`);
    }
    slave.equipment = [...equipment, itemId];
    if (slave.raidEquipped === true) {
      slave.raidMaxHp = slaveMaxHp(slave);
      slave.raidHp = Math.min(slave.raidHp ?? slave.raidMaxHp, slave.raidMaxHp);
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'remove-slave-item') {
    const slaveId = payload.slaveId;
    const itemId = payload.itemId;
    if (typeof slaveId !== 'string' || typeof itemId !== 'string') {
      throw new TypeError('A slave and an item are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Equipment cannot change during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const equipment = slave.equipment ?? [];
    if (!equipment.includes(itemId)) {
      throw new Error('This slave does not wear this item.');
    }
    slave.equipment = equipment.filter((id) => id !== itemId);
    if (slave.raidEquipped === true) {
      slave.raidMaxHp = slaveMaxHp(slave);
      slave.raidHp = Math.min(slave.raidHp ?? slave.raidMaxHp, slave.raidMaxHp);
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'recall-slave') {
    const slaveId = payload.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Slaves cannot be recalled during an invasion.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const postedRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
    if (postedRoom === undefined || postedRoom.kind === 'slave_room') {
      throw new Error('This slave is not posted in a dungeon floor.');
    }
    postedRoom.occupants = postedRoom.occupants.filter(
      (occupant) => !(occupant.kind === 'slave' && occupant.slaveId === slaveId),
    );
    slave.roomId = null;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'hold-scene') {
    const slaveId = payload.slaveId;
    const sceneId = payload.sceneId;
    if (typeof slaveId !== 'string' || typeof sceneId !== 'string') {
      throw new TypeError('A slave and a scene are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Scenes cannot be held during a raid.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const scene = characterScenes.find((item) => item.id === sceneId);
    if (scene === undefined) {
      throw new Error('Scene not found.');
    }
    if (slave.fatigue + SCENE_FATIGUE_COST > SCENE_MAX_FATIGUE) {
      throw new Error('She is too exhausted for a scene right now.');
    }
    const reaction = sceneReactionFor(
      { kinks: slave.kinks ?? [], turnOffs: slave.turnOffs ?? [] },
      scene.tags,
    );
    const charmPercent = reaction.charmPercent + slaveEffectPercent(slave, 'charmTrainingPercent');
    const obediencePercent =
      reaction.obediencePercent + slaveEffectPercent(slave, 'obedienceTrainingPercent');
    const corruptionPercent =
      reaction.corruptionPercent +
      slaveEffectPercent(slave, 'corruptionPercent') -
      Math.floor(slave.obedience / 4);
    const charmDelta = Math.max(1, Math.round((SCENE_CHARM_BASE * (100 + charmPercent)) / 100));
    const obedienceDelta = Math.max(
      0,
      Math.round((SCENE_OBEDIENCE_BASE * (100 + obediencePercent)) / 100),
    );
    const corruptionDelta = Math.max(
      0,
      Math.round((SCENE_CORRUPTION_BASE * (100 + corruptionPercent)) / 100),
    );
    const experiencePercent =
      reaction.experiencePercent + slaveEffectPercent(slave, 'sceneExperiencePercent');
    const experienceDelta = Math.max(
      1,
      Math.round((SCENE_EXPERIENCE * (100 + experiencePercent)) / 100),
    );
    slave.charm = Math.min(100, slave.charm + charmDelta);
    slave.obedience = Math.min(100, slave.obedience + obedienceDelta);
    slave.corruption = Math.min(100, slave.corruption + corruptionDelta);
    slave.fatigue = Math.min(SCENE_MAX_FATIGUE, slave.fatigue + SCENE_FATIGUE_COST);
    if (addSlaveExperience(slave, experienceDelta) > 0) {
      refreshSlaveRaidVitals(slave);
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'train-slave-skill') {
    const slaveId = payload.slaveId;
    const skillId = payload.skillId;
    if (typeof slaveId !== 'string' || typeof skillId !== 'string') {
      throw new TypeError('A slave and a skill are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Training is unavailable during a raid.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const definition = characterSkillFor(skillId);
    if (definition === undefined) {
      throw new Error('Skill not found.');
    }
    const rank = slave.skills?.[skillId] ?? 0;
    if (rank >= definition.maxRank) {
      throw new Error('This skill is already mastered.');
    }
    if (slaveLevel(slave) < definition.requiredLevel) {
      throw new Error(`Training this skill requires slave level ${definition.requiredLevel}.`);
    }
    const nextRank = rank + 1;
    const cost = SLAVE_SKILL_TRAIN_COST * BigInt(nextRank);
    if (slaveTrainingPoints(slave) < nextRank) {
      throw new Error(`Training this skill requires ${nextRank} Training Points.`);
    }
    if (state.dungeon.gold < cost) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -cost, `slave-skill-training:${slaveId}:${skillId}`);
    slave.skills = { ...(slave.skills ?? {}), [skillId]: nextRank };
    slave.trainingPoints = slaveTrainingPoints(slave) - nextRank;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'train-slave-stat') {
    const slaveId = payload.slaveId;
    const stat = payload.stat;
    if (
      typeof slaveId !== 'string' ||
      typeof stat !== 'string' ||
      !characterStats.some((definition) => definition.id === stat)
    ) {
      throw new TypeError('A slave and a valid characteristic are required.');
    }
    if (state.activeRaid !== null) {
      throw new Error('Training is unavailable during a raid.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    const value = slave.stats[stat] ?? 0;
    if (value >= MAX_CHARACTER_STAT) {
      throw new Error('This characteristic is already at its maximum.');
    }
    if (slaveTrainingPoints(slave) < 1) {
      throw new Error('Not enough Training Points. Level up to gain more.');
    }
    slave.stats[stat] = value + 1;
    slave.trainingPoints = slaveTrainingPoints(slave) - 1;
    refreshSlaveRaidVitals(slave);
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'upgrade-research') {
    if (state.researchLevel >= MAX_RESEARCH_LEVEL) {
      throw new Error('Research is already mastered.');
    }
    const cost = RESEARCH_LEVEL_COSTS[state.researchLevel]!;
    if (state.dungeon.gold < cost) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -cost, `research:${state.researchLevel + 1}`);
    state.researchLevel += 1;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  } else if (actionId === 'build-amenity' || actionId === 'enter-amenity') {
    const amenityId = payload.amenityId;
    if (typeof amenityId !== 'string') {
      throw new TypeError('An amenity id is required.');
    }
    const amenity = amenitiesDto(state).find((item) => item.id === amenityId);
    if (amenity === undefined || !amenity.action.enabled || amenity.action.id !== actionId) {
      throw new Error(amenity?.action.disabledReason ?? 'Amenity action is not available.');
    }
    if (actionId === 'build-amenity') {
      const definition = AMENITY_DEFINITIONS.find((item) => item.id === amenityId);
      if (definition === undefined || !('cost' in definition)) {
        throw new Error('Amenity cannot be built.');
      }
      state.services.ledger.apply(state.dungeon, -definition.cost, `build-amenity:${amenityId}`);
      state.builtAmenities.add(amenityId);
    } else {
      state.activeView = 'amenity-room';
      state.activeAmenityId = amenityId;
    }
  } else if (actionId === 'back-to-amenities') {
    state.activeView = 'amenities';
    state.activeAmenityId = null;
  } else if (actionId === 'construct-building' || actionId === 'upgrade-building') {
    const buildingId = payload.buildingId;
    if (typeof buildingId !== 'string') {
      throw new TypeError('A building id is required.');
    }
    const building = buildingFor(buildingId);
    if (building === undefined) {
      throw new Error('Unknown building.');
    }
    const level = buildingLevel(state, buildingId);
    const expected = actionId === 'construct-building' ? 0 : Math.min(level, building.maxLevel - 1);
    if (level !== expected || level >= building.maxLevel) {
      throw new Error('This building action is not available at its current level.');
    }
    const goldCost = BigInt(building.goldCost[level] ?? 0);
    const materialCost = building.materialCost[level] ?? 0;
    if (state.dungeon.gold < goldCost) {
      throw new Error('Not enough Gold.');
    }
    if (dungeonMaterials(state) < materialCost) {
      throw new Error('Not enough Materials.');
    }
    if (buildingId !== 'workshop' && buildingLevel(state, 'workshop') < 1) {
      throw new Error('Build the Workshop first — it anchors the rest of the dungeon.');
    }
    state.services.ledger.apply(state.dungeon, -goldCost, `${actionId}:${buildingId}:level-${level + 1}`);
    spendMaterials(state, materialCost);
    state.buildings.set(buildingId, level + 1);
  } else if (actionId === 'craft-item') {
    const recipeId = payload.recipeId;
    if (typeof recipeId !== 'string') {
      throw new TypeError('A recipe id is required.');
    }
    const recipe = craftRecipeFor(recipeId);
    if (recipe === undefined) {
      throw new Error('Unknown recipe.');
    }
    const workshopLevel = buildingLevel(state, 'workshop');
    if (workshopLevel < recipe.requiredWorkshopLevel) {
      throw new Error(`Requires Workshop level ${recipe.requiredWorkshopLevel}.`);
    }
    const goldCost = craftGoldCost(state, recipe);
    if (state.dungeon.gold < goldCost) {
      throw new Error('Not enough Gold.');
    }
    if (dungeonMaterials(state) < recipe.materialCost) {
      throw new Error('Not enough Materials.');
    }
    state.services.ledger.apply(state.dungeon, -goldCost, `craft:${recipe.itemId}`);
    spendMaterials(state, recipe.materialCost);
    state.itemStock[recipe.itemId] = (state.itemStock[recipe.itemId] ?? 0) + 1;
  } else if (actionId === 'open-raid-diary') {
    state.activeView = 'raid-diary';
  } else if (actionId === 'main-menu') {
    state.activeView = 'main-menu';
    state.activeTownLocationId = null;
    state.activeAmenityId = null;
  } else if (actionId === 'quick-menu') {
    state.activeView = 'quick-menu';
  } else {
    throw new Error('Unknown dungeon action.');
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function getRaidEvents(state: GameState, raidId: string) {
  const events = state.raidEvents.get(raidId);
  if (events === undefined) {
    throw new Error('Raid not found.');
  }
  return events;
}

export function getRaidReport(state: GameState, raidId: string): RaidReportDto {
  const report = state.raidReports.get(raidId);
  if (report === undefined) {
    throw new Error('Raid report not found.');
  }
  return report;
}

export function listRaidReports(state: GameState): RaidReportDto[] {
  return [...state.raidReports.values()].sort((left, right) => right.day - left.day);
}

export function actionIdFrom(value: string): RoomActionId {
  switch (value) {
    case 'arm-trap':
    case 'disarm-trap':
    case 'remove-occupant':
    case 'upgrade-room':
    case 'assign-slave':
    case 'unassign-slave':
    case 'build-room':
    case 'open-room':
    case 'move-room-up':
    case 'move-room-down':
    case 'place-trap':
    case 'place-monster':
    case 'train-slave':
    case 'train-slave-lust':
    case 'post-slave':
    case 'recall-slave':
    case 'train-monster':
    case 'evolve-monster':
    case 'recover-slave':
      return value;
    default:
      throw new Error(`Unknown room action "${value}".`);
  }
}

export function contentRoomIds(): readonly string[] {
  return roomDefinitions.map((room) => room.id);
}
