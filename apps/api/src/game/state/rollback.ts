import { isDeepStrictEqual } from 'node:util';
import { scenes } from '../../../../../packages/content/src/index.js';
import { Domination } from '../../../../../packages/lust/src/domination.js';
import { RaidSim, SeededRandom, World } from '../../../../../packages/sim/src/index.js';
import type { ActiveRaid, GameState } from './types.js';
import { heritageBattleModifiers } from '../soul/heritages.js';

type ActiveRaidRollback = {
  readonly fields: Omit<ActiveRaid, 'world' | 'rng' | 'sim' | 'raid' | 'domination'>;
  readonly raid: ActiveRaid['raid'];
  readonly world: ReturnType<World['snapshot']>;
  readonly rng: ReturnType<SeededRandom['snapshot']>;
  readonly domination: ReturnType<Domination['snapshot']> | null;
};

/**
 * Instantané de restauration utilisé par les transactions de commandes (PNJ, ville)
 * et par la résolution de fin de journée. Couvre toutes les mutations qu'une
 * commande peut produire : héros (XP, niveau, points, ressources, cohérence),
 * donjon, état urbain, chaîne NTR, relations, dialogue, temps, RNG et
 * identifiants. La restauration préserve l'identité des objets racine
 * (Object.assign) pour ne pas invalider les références capturées par les appelants.
 */
export interface StateRollback {
  readonly versus: GameState['versus'];
  readonly dungeon: GameState['dungeon'];
  readonly player: GameState['player'];
  readonly city: GameState['city'];
  readonly npcs: GameState['npcs'];
  readonly relations: GameState['relations'];
  readonly progression: GameState['progression'];
  readonly dialogue: GameState['dialogue'];
  readonly dialogueQueue: GameState['dialogueQueue'];
  readonly tsunadeDebt: GameState['tsunadeDebt'];
  readonly day: number;
  readonly reputationGoal: number;
  readonly threat: number;
  readonly researchLevel: number;
  readonly rank: number;
  readonly difficulty: GameState['difficulty'];
  readonly dayEvent: GameState['dayEvent'];
  readonly knownSpellIds: Set<string>;
  readonly preparedSpellIds: Set<string>;
  readonly slaveRooms: GameState['slaveRooms'];
  readonly floorSlots: GameState['floorSlots'];
  readonly floorRoomIds: string[];
  readonly builtAmenities: Set<string>;
  readonly buildings: Map<string, number>;
  readonly itemStock: Record<string, number>;
  readonly materialCursor: number;
  readonly domainInventory: GameState['domainInventory'];
  readonly craftingHistory: GameState['craftingHistory'];
  readonly layoutEditing: boolean;
  readonly activeAmenityId: string | null;
  readonly setupComplete: boolean;
  readonly reconstructionDraft: GameState['reconstructionDraft'];
  readonly reconstructionDifficulty: GameState['reconstructionDifficulty'];
  readonly onboardingStage: GameState['onboardingStage'];
  readonly narrativeStepId: string | null;
  readonly narrative: GameState['narrative'];
  readonly activeRaid: ActiveRaidRollback | null;
  readonly urbanCompanionId: GameState['urbanCompanionId'];
  readonly urbanRegistry: GameState['urbanRegistry'];
  readonly urbanBattle: GameState['urbanBattle'];
  readonly pendingDemon: GameState['pendingDemon'];
  readonly marketStock: GameState['marketStock'];
  readonly raidEvents: GameState['raidEvents'];
  readonly raidReports: GameState['raidReports'];
  readonly missions: GameState['missions'];
  readonly encyclopedia: GameState['encyclopedia'];
  readonly storyFlags: GameState['storyFlags'];
  readonly storyClues: number;
  readonly searchHeat: number;
  readonly surface: GameState['surface'];
  readonly activeView: GameState['activeView'];
  readonly activeTownLocationId: string | null;
  readonly idSequence: number;
  readonly clockTick: number;
}

function captureActiveRaid(state: GameState): ActiveRaidRollback | null {
  const active = state.activeRaid;
  if (active === null) return null;
  const { world, rng, sim: _sim, raid, domination, ...fields } = active;
  void _sim;
  return {
    fields: structuredClone(fields),
    raid: structuredClone(raid),
    world: world.snapshot(),
    rng: rng.snapshot(),
    domination: domination?.snapshot() ?? null,
  };
}

function restoreActiveRaid(state: GameState, snapshot: ActiveRaidRollback): ActiveRaid {
  const world = World.restore({ next: state.nextId }, snapshot.world);
  const rng = SeededRandom.restore(snapshot.rng);
  return {
    ...snapshot.fields,
    raid: structuredClone(snapshot.raid),
    world,
    rng,
    sim: new RaidSim(world, state.services.policies, rng, scenes, heritageBattleModifiers(state)),
    domination: snapshot.domination === null ? null : Domination.restore(snapshot.domination),
  };
}

export function captureRollback(state: GameState): StateRollback {
  return {
    versus: structuredClone(state.versus),
    dungeon: structuredClone(state.dungeon),
    player: structuredClone(state.player),
    city: structuredClone(state.city),
    npcs: state.npcs === undefined ? undefined : structuredClone(state.npcs),
    relations: state.relations === undefined ? undefined : structuredClone(state.relations),
    progression: state.progression === undefined ? undefined : structuredClone(state.progression),
    dialogue: state.dialogue === undefined ? undefined : structuredClone(state.dialogue),
    dialogueQueue: state.dialogueQueue === undefined ? undefined : structuredClone(state.dialogueQueue),
    tsunadeDebt: state.tsunadeDebt === undefined ? undefined : structuredClone(state.tsunadeDebt),
    day: state.day,
    reputationGoal: state.reputationGoal,
    threat: state.threat,
    researchLevel: state.researchLevel,
    rank: state.rank,
    difficulty: state.difficulty,
    dayEvent: state.dayEvent === null ? null : structuredClone(state.dayEvent),
    knownSpellIds: structuredClone(state.knownSpellIds),
    preparedSpellIds: structuredClone(state.preparedSpellIds),
    slaveRooms: structuredClone(state.slaveRooms),
    floorSlots: structuredClone(state.floorSlots),
    floorRoomIds: structuredClone(state.floorRoomIds),
    builtAmenities: structuredClone(state.builtAmenities),
    buildings: structuredClone(state.buildings),
    itemStock: structuredClone(state.itemStock),
    materialCursor: state.materialCursor,
    domainInventory: structuredClone(state.domainInventory),
    craftingHistory: structuredClone(state.craftingHistory),
    layoutEditing: state.layoutEditing,
    activeAmenityId: state.activeAmenityId,
    setupComplete: state.setupComplete,
    reconstructionDraft: state.reconstructionDraft === undefined
      ? undefined
      : structuredClone(state.reconstructionDraft),
    reconstructionDifficulty: state.reconstructionDifficulty,
    onboardingStage: state.onboardingStage,
    narrativeStepId: state.narrativeStepId,
    narrative: state.narrative === undefined ? undefined : structuredClone(state.narrative),
    activeRaid: captureActiveRaid(state),
    urbanCompanionId: state.urbanCompanionId,
    urbanRegistry: structuredClone(state.urbanRegistry),
    urbanBattle: structuredClone(state.urbanBattle ?? null),
    pendingDemon: state.pendingDemon === null ? null : structuredClone(state.pendingDemon),
    marketStock: structuredClone(state.marketStock),
    raidEvents: structuredClone(state.raidEvents),
    raidReports: structuredClone(state.raidReports),
    missions: state.missions === undefined ? undefined : structuredClone(state.missions),
    encyclopedia: state.encyclopedia === undefined ? undefined : structuredClone(state.encyclopedia),
    storyFlags: structuredClone(state.storyFlags),
    storyClues: state.storyClues,
    searchHeat: state.searchHeat,
    surface: structuredClone(state.surface),
    activeView: state.activeView,
    activeTownLocationId: state.activeTownLocationId,
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
}

export function restoreRollback(state: GameState, snapshot: StateRollback): void {
  state.versus = snapshot.versus;
  replaceRoot(state.dungeon, snapshot.dungeon);
  replaceRoot(state.player, snapshot.player);
  replaceRoot(state.city, snapshot.city);
  state.npcs = snapshot.npcs;
  state.relations = snapshot.relations;
  state.progression = snapshot.progression;
  state.dialogue = snapshot.dialogue;
  state.dialogueQueue = snapshot.dialogueQueue;
  state.tsunadeDebt = snapshot.tsunadeDebt;
  state.day = snapshot.day;
  state.reputationGoal = snapshot.reputationGoal;
  state.threat = snapshot.threat;
  state.researchLevel = snapshot.researchLevel;
  state.rank = snapshot.rank;
  state.difficulty = snapshot.difficulty;
  state.dayEvent = snapshot.dayEvent;
  state.knownSpellIds = snapshot.knownSpellIds;
  state.preparedSpellIds = snapshot.preparedSpellIds;
  state.slaveRooms = snapshot.slaveRooms;
  state.floorSlots = snapshot.floorSlots;
  state.floorRoomIds = snapshot.floorRoomIds;
  state.builtAmenities = snapshot.builtAmenities;
  state.buildings = snapshot.buildings;
  state.itemStock = snapshot.itemStock;
  state.materialCursor = snapshot.materialCursor;
  state.domainInventory = snapshot.domainInventory;
  state.craftingHistory = snapshot.craftingHistory;
  state.layoutEditing = snapshot.layoutEditing;
  state.activeAmenityId = snapshot.activeAmenityId;
  state.setupComplete = snapshot.setupComplete;
  state.reconstructionDraft = snapshot.reconstructionDraft;
  state.reconstructionDifficulty = snapshot.reconstructionDifficulty;
  state.onboardingStage = snapshot.onboardingStage;
  state.narrativeStepId = snapshot.narrativeStepId;
  state.narrative = snapshot.narrative;
  state.activeRaid = snapshot.activeRaid === null ? null : restoreActiveRaid(state, snapshot.activeRaid);
  state.urbanCompanionId = snapshot.urbanCompanionId;
  state.urbanRegistry = snapshot.urbanRegistry;
  state.urbanBattle = snapshot.urbanBattle;
  state.pendingDemon = snapshot.pendingDemon;
  state.marketStock = snapshot.marketStock;
  state.raidEvents = snapshot.raidEvents;
  state.raidReports = snapshot.raidReports;
  state.missions = snapshot.missions;
  state.encyclopedia = snapshot.encyclopedia;
  state.storyFlags = snapshot.storyFlags;
  state.storyClues = snapshot.storyClues;
  state.searchHeat = snapshot.searchHeat;
  state.surface = snapshot.surface;
  state.activeView = snapshot.activeView;
  state.activeTownLocationId = snapshot.activeTownLocationId;
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
}

function replaceRoot<T extends object>(target: T, snapshot: T): void {
  for (const key of Object.keys(target)) {
    Reflect.deleteProperty(target, key);
  }
  Object.assign(target, snapshot);
}

/** Enveloppe une opération dite « unsafe » : toute exception restaure l'état complet. */
export function runInTransaction<T>(state: GameState, operation: () => T): T {
  const snapshot = captureRollback(state);
  try {
    return operation();
  } catch (error) {
    // Un refus avant mutation ne doit pas invalider les références détenues par les appelants.
    if (!isDeepStrictEqual(captureRollback(state), snapshot)) restoreRollback(state, snapshot);
    throw error;
  }
}
