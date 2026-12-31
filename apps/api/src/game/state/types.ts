import type { SoulState } from '../soul/architecture.js';
import type { PrimaryStatId, PrimaryStats, Affinities } from '../../../../../packages/domain/src/stats.js';
import type {
  GameView,
  RaidReportDto,
  RaidDefeatedRaiderDto,
  DominationSceneDto,
} from '../../../../../packages/contracts/src/rooms.js';
import type { Dungeon, RaidActor } from '../../../../../packages/domain/src/models.js';
import type { DayEventDef, SinState } from '../../../../../packages/content/src/index.js';
import type { DemonAlly, RaidState } from '../../../../../packages/sim/src/raidSim.js';
import type { DomainEvent } from '../../../../../packages/sim/src/world.js';
import { createOccupantPolicies } from '../../../../../packages/domain/src/occupants.js';
import type { CityState } from '../../../../../packages/domain/src/city.js';
import type { EquipmentState, InventoryState } from '../../../../../packages/domain/src/equipment.js';
import type { CraftingHistoryEntry } from '../../../../../packages/domain/src/crafting.js';
import {
  RoomPlacementService,
  LedgerService,
  SlaveAssignmentService,
  SlaveJobService,
  TrainingService,
  UpgradeService,
  DayEconomyService,
} from '../../../../../packages/domain/src/services.js';
import { World, RaidSim, SeededRandom } from '../../../../../packages/sim/src/index.js';
import { Domination } from '../../../../../packages/lust/src/domination.js';
import type { NpcChainSnapshot } from '../../../../../packages/lust/src/npc/index.js';
import type { CharacterOriginId, OnboardingStage, PlayerAppearance } from '../onboarding/state.js';

export interface RoomSlot {
  id: string;
  title: string;
  roomId: string;
  built: boolean;
  cost: bigint;
}

export interface DungeonFloorSlot {
  id: string;
  title: string;
  roomId: string;
  built: boolean;
  cost: bigint;
  requiredRank: number;
}

export type HeroStatId = PrimaryStatId;

type PlayerStats = PrimaryStats;

export interface HeroBonus {
  upkeepDiscountPercent: number;
  manaPerNight: number;
  energyPerNight: number;
  captureExperienceBonusPercent: number;
  spellMagnitudePercent: number;
  shadowStrikeDamagePercent: number;
  preparedSpellSlots: number;
  materialsCapacityPercent: number;
}

export interface PlayerResources {
  name: string;
  originId: CharacterOriginId | null;
  heritageBonusOrigin?: CharacterOriginId | null;
  creationAllocation?: Partial<PrimaryStats>;
  appearance: PlayerAppearance;
  soul: SoulState;
  /** Registre des Péchés : Souillure, talents, moules, onaholes et baux. */
  sin: SinState;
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
  equipmentState: EquipmentState;
  portraitId: string | null;
  customPortraitUrl: string | null;
  customPortraitDataUrl?: string | null;
  /** Historical identifiers retained when their catalog entries no longer exist. */
  retiredClassId?: string;
  retiredPortraitId?: string;
  retiredEquipmentId?: string;
  spellRanks: Record<string, number>;
}

export interface MarketSlaveOffer {
  id: string;
  name: string;
  price: bigint;
  charm: number;
  obedience: number;
  corruption: number;
  fatigue: number;
}

/** Connaissance Encyclopédie acquise par le joueur ; persistée avec la partie. */
export interface EncyclopediaKnowledge {
  /** Niveau de connaissance atteint par entrée (0 = inconnue). */
  levels: Record<string, number>;
  /** Jour de première découverte par entrée. */
  firstSeenDay: Record<string, number>;
  /** Lieux de la ville visités au moins une fois. */
  visitedTownLocations: string[];
  /** Dernières découvertes, plus récentes d'abord. */
  recent: { id: string; day: number }[];
}

export interface GameState {
  versus?: import('../versus/types.js').RivalWorld;
  missions?: import('../missions/engine.js').MissionRegistry;
  surface: import('../../../../../packages/domain/src/worldProgress.js').WorldProgress;
  dungeon: Dungeon;
  player: PlayerResources;
  day: number;
  reputationGoal: number;
  threat: number;
  researchLevel: number;
  /** Persistent external attention; distinct from immediate threat and reputation. */
  searchHeat: number;
  /** Relations sociales directionnelles ; absent des très vieilles sauvegardes. */
  relations?: import('../relations/types.js').RelationsSnapshot;
  /** Registre des récompenses de progression (reçus PG/PS) ; absent des vieilles sauvegardes. */
  progression?: import('../progression/types.js').ProgressionLedger;
  /** Session de dialogue Visual Novel courante ; une seule à la fois. */
  dialogue?: import('../dialogue/state.js').DialogueSession | null;
  /** File persistante des remises narratives en attente (une seule active). */
  dialogueQueue?: import('../dialogue/state.js').DialogueSession[];
  /** État versionné des quêtes personnelles qui ne tiennent pas dans des flags. */
  tsunadeDebt?: import('../quests/tsunadeDebtState.js').TsunadeDebtState | null;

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
  /** Stock historique d'équipement pour les résidents ; conservé pour compatibilité. */
  itemStock: Record<string, number>;
  /** Réserve persistante du nouveau crafting, distincte du stock historique et du héros. */
  materialCursor: number;
  domainInventory: InventoryState;
  /** Historique récent des fabrications du nouveau crafting. */
  craftingHistory: CraftingHistoryEntry[];
  layoutEditing: boolean;
  activeView: GameView;
  activeTownLocationId: string | null;
  activeAmenityId: string | null;
  setupComplete: boolean;
  reconstructionDraft?: PlayerResources;
  reconstructionDifficulty?: GameState['difficulty'];
  /** Persistent position in the redesigned new-player journey. */
  onboardingStage: OnboardingStage;
  storyFlags: Record<string, boolean>;
  storyClues: number;
  narrativeStepId: string | null;
  /** Runtime narratif générique ; absent des saves antérieures au bloc v1. */
  narrative?: import('../narrative/types.js').NarrativeRuntimeState;
  activeRaid: ActiveRaid | null;
  urbanCompanionId?: string | null;
  urbanRegistry?: import('../urban/registry.js').UrbanRegistry;
  urbanBattle?: import('../urban/combat.js').UrbanBattle | null;
  pendingDemon: DemonAlly | null;
  marketStock: MarketSlaveOffer[];
  raidEvents: Map<string, DomainEvent[]>;
  raidReports: Map<string, RaidReportDto>;
  city: CityState;
  /** Savoir Encyclopédie du joueur ; absent des très vieilles sauvegardes. */
  encyclopedia?: EncyclopediaKnowledge;
  /** Vol de PNJ (NTR) : instantané persistant de la chaîne de liens ; absent des vieilles sauvegardes. */
  npcs?: NpcChainSnapshot;
  services: GameServices;
  nextId(): string;
  idSequence(): number;
  clockTick(): number;
  now(): number;
  advanceClock(): void;
  restoreCounters(sequence: number, tick: number): void;
}

export interface GameServices {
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

export interface ActiveRaid {
  id: string;
  day: number;
  world: World;
  sim: RaidSim;
  rng: SeededRandom;
  raid: RaidState;
  raiderCount: number;
  raiderIndex: number;
  raiderLevels: number[];
  /** Stable métier IDs are persisted so catalogue order changes cannot reroll an active raid. */
  raiderProfileIds: string[];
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
  /** Variante tirée à l'apparition ; toutes les scènes de cette raider la réutilisent. */
  raiderVariantId: string;
  allies: RaidActor[];
}
