import type { Dungeon, LedgerEntry } from '../../../../../packages/domain/src/models.js';
import type {
  PlayerResources,
  GameState,
  RoomSlot,
  DungeonFloorSlot,
  MarketSlaveOffer,
} from '../state/types.js';
import type { DayEventDef } from '../../../../../packages/content/src/index.js';
import type { ActiveRaid } from '../state/types.js';
import type { WorldSnapshot } from '../../../../../packages/sim/src/world.js';
import type { Domination } from '../../../../../packages/lust/src/domination.js';
import type { DomainEvent } from '../../../../../packages/sim/src/world.js';
import type { RaidReportDto } from '../../../../../packages/contracts/src/rooms.js';
import type { DemonAlly } from '../../../../../packages/sim/src/raidSim.js';
import type { CityState } from '../../../../../packages/domain/src/city.js';
import type { InventoryState } from '../../../../../packages/domain/src/equipment.js';
import type { CraftingHistoryEntry } from '../../../../../packages/domain/src/crafting.js';
import { validateCityState } from '../../../../../packages/domain/src/city.js';
import { isRecord, isInteger } from '../state/validation.js';
import { decodeSaveValue } from './codec.js';
import { validateSoul } from '../soul/architecture.js';
import { validateWorldProgress } from '../world/save.js';
import type { WorldProgress } from '../../../../../packages/domain/src/worldProgress.js';
import { PROLOGUE_STEPS } from '../../../../../packages/content/src/index.js';
import { isOnboardingStage, type OnboardingStage } from '../onboarding/state.js';
import { normalizeNarrativeRuntimeState } from '../narrative/persistence.js';

export type ActiveRaidSnapshot = Omit<ActiveRaid, 'world' | 'sim' | 'rng' | 'domination'> & {
  world: WorldSnapshot;
  rng: number[];
  domination: ReturnType<Domination['snapshot']> | null;
};

export interface SaveSnapshot {
  missions?: import('../missions/engine.js').MissionRegistry;
  format: 'game-reprise-save';
  version: 1 | 2 | 3;
  activeRaid?: ActiveRaidSnapshot;
  dungeon: Dungeon;
  versus?: GameState['versus'];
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
  buildings?: Map<string, number>;
  itemStock?: Record<string, number>;
  /** Added after v3; absent from legacy saves. */
  materialsVersion?: 1;
  materialCursor?: number;
  domainInventory?: InventoryState;
  craftingHistory?: CraftingHistoryEntry[];
  layoutEditing: boolean;
  setupComplete: boolean;
  onboardingStage?: OnboardingStage;
  reconstructionDraft?: PlayerResources;
  reconstructionDifficulty?: GameState['difficulty'];
  storyFlags?: Record<string, boolean>;
  storyClues?: number;
  narrativeStepId?: string | null;
  /** Bloc narratif v1 ; absent des sauvegardes legacy. */
  narrative?: unknown;
  marketStock: MarketSlaveOffer[];
  raidEvents: Map<string, DomainEvent[]>;
  raidReports: Map<string, RaidReportDto>;
  pendingDemon?: DemonAlly | null;
  city?: CityState;
  world?: WorldProgress;
  /** Instantané du vol de PNJ ; absent des très vieilles sauvegardes. */
  npcs?: unknown;
  /** Relations sociales directionnelles ; absent des très vieilles sauvegardes. */
  relations?: unknown;
  /** Registre des récompenses de progression ; absent des vieilles sauvegardes. */
  progression?: unknown;
  /** Session de dialogue courante ; absent des vieilles sauvegardes. */
  dialogue?: unknown;
  /** File des remises narratives en attente ; absent des vieilles sauvegardes. */
  dialogueQueue?: unknown;
  tsunadeDebt?: unknown;
  urbanCompanionId?: unknown;
  urbanRegistry?: unknown;
  urbanBattle?: unknown;
  encyclopedia?: {
    levels?: Record<string, unknown>;
    firstSeenDay?: Record<string, unknown>;
    visitedTownLocations?: unknown;
    recent?: unknown;
  };
  idSequence: number;
  clockTick: number;
}

function isLedger(value: unknown): value is LedgerEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.dungeonId === 'string' &&
        typeof entry.delta === 'bigint' &&
        typeof entry.reason === 'string' &&
        isInteger(entry.at),
    )
  );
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

export function readSnapshot(serialized: unknown): SaveSnapshot {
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
  if (value.version===2 && isRecord(player) && isRecord(player.soul)) {
    for (const [field,initial] of Object.entries({mutationHistory:[],ritual:null,sanctuaryLevel:1,factionStanding:{},lastAudienceDay:0})) {
      if (!Object.hasOwn(player.soul,field)) player.soul[field]=initial;
    }
  }
  for (const owner of [player, value.reconstructionDraft]) {
    if (!isRecord(owner) || !isRecord(owner.soul)) continue;
    if (!Object.hasOwn(owner.soul, 'contracts')) owner.soul.contracts = [];
    if (!Object.hasOwn(owner.soul, 'resonanceResource')) owner.soul.resonanceResource = 0;
    if (!Object.hasOwn(owner.soul, 'recoveryMinutes')) owner.soul.recoveryMinutes = {};
  }
  const validDungeon =
    isRecord(dungeon) &&
    typeof dungeon.id === 'string' &&
    typeof dungeon.name === 'string' &&
    typeof dungeon.gold === 'bigint' &&
    dungeon.gold >= 0n &&
    isInteger(dungeon.reputation) &&
    isInteger(dungeon.version) &&
    dungeon.rooms instanceof Map &&
    dungeon.slaves instanceof Map &&
    (dungeon.characters === undefined || dungeon.characters instanceof Map) &&
    dungeon.upgrades instanceof Map &&
    isLedger(dungeon.ledger);
  const validPlayer =
    isRecord(player) &&
    typeof player.name === 'string' &&
    (value.version === 1 ? player.soul === undefined && ['warden', 'arcanist', 'tactician'].includes(String(player.classId)) :
      validateSoul(player.soul)) &&
    isInteger(player.level) && player.level > 0 &&
    isInteger(player.experience) && player.experience >= 0 &&
    isInteger(player.le) &&
    player.le >= 0 &&
    isInteger(player.energy) &&
    isInteger(player.mana) && player.mana >= 0 && Number(player.energy) >= 0 && Number(player.le) >= 0;
  if (
    value.format !== 'game-reprise-save' ||
    (value.version !== 1 && value.version !== 2 && value.version !== 3) ||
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
    (value.materialsVersion !== undefined && value.materialsVersion !== 1) ||
    (value.materialCursor !== undefined && (!Number.isSafeInteger(value.materialCursor) || Number(value.materialCursor) < 0)) ||
    (value.domainInventory !== undefined && (!isRecord(value.domainInventory) || !Array.isArray(value.domainInventory.stacks) || !Array.isArray(value.domainInventory.instances))) ||
    (value.craftingHistory !== undefined && !Array.isArray(value.craftingHistory)) ||
    typeof value.layoutEditing !== 'boolean' ||
    typeof value.setupComplete !== 'boolean' ||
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

  if (value.narrative !== undefined) {
    try {
      value.narrative = normalizeNarrativeRuntimeState(value.narrative);
    } catch (error) {
      throw new TypeError('Save data contains an invalid narrative state.', { cause: error });
    }
  }
  if (value.version === 3 && (!isOnboardingStage(value.onboardingStage) || (value.narrativeStepId != null && (typeof value.narrativeStepId !== 'string' || !Object.hasOwn(PROLOGUE_STEPS, value.narrativeStepId))))) throw new TypeError('Invalid prologue state.');
  if (value.activeRaid !== undefined) {
    const raid = value.activeRaid;
    if (value.version !== 3 || !isRecord(raid) || !isRecord(raid.world) || !Array.isArray(raid.rng) || !isRecord(raid.raid) ||
      !Array.isArray(raid.raid.roomIds) || !(raid.raid.lastSpellAt instanceof Map) || !isRecord(raid.raid.raider) ||
      !Array.isArray(raid.world.events) || !isInteger(raid.raiderIndex) || !isInteger(raid.raiderCount) ||
      (raid.raiderProfileIds === undefined && raid.raiderProfileIndexes === undefined) ||
      (raid.raiderProfileIds !== undefined && (!Array.isArray(raid.raiderProfileIds) || !raid.raiderProfileIds.every(id => typeof id === 'string'))) ||
      (raid.raiderProfileIndexes !== undefined && (!Array.isArray(raid.raiderProfileIndexes) || !raid.raiderProfileIndexes.every(isInteger))) ||
      typeof raid.complete !== 'boolean') throw new TypeError('Invalid active raid save.');
  }
  if (value.reconstructionDraft !== undefined) {
    if (!isRecord(value.reconstructionDraft) || !validateSoul(value.reconstructionDraft.soul) || typeof value.reconstructionDraft.name !== 'string') throw new TypeError('Invalid reconstruction draft.');
  }
  if (value.reconstructionDifficulty !== undefined && !['casual', 'normal', 'brutal'].includes(String(value.reconstructionDifficulty))) throw new TypeError('Invalid reconstruction difficulty.');
  if (value.world !== undefined) value.world = validateWorldProgress(value.world);
  if (value.city !== undefined) {
    try {
      value.city = validateCityState(value.city);
    } catch (error) {
      throw new TypeError('Save data contains an invalid city state.', { cause: error });
    }
  }

  // Legacy optional fields are normalized by restoreSave after validating the v1 envelope.
  return value as unknown as SaveSnapshot;
}
