import type { GameState } from './types.js';

/**
 * Instantané de restauration utilisé par les transactions de commandes (PNJ, ville)
 * et par la résolution de fin de journée. Couvre toutes les mutations qu'une
 * commande peut produire : héros (XP, niveau, points, ressources, cohérence),
 * donjon, état urbain, chaîne NTR, relations, dialogue, temps, RNG et
 * identifiants. La restauration préserve l'identité des objets racine
 * (Object.assign) pour ne pas invalider les références capturées par les appelants.
 */
export interface StateRollback {
  readonly dungeon: GameState['dungeon'];
  readonly player: GameState['player'];
  readonly city: GameState['city'];
  readonly npcs: GameState['npcs'];
  readonly relations: GameState['relations'];
  readonly dialogue: GameState['dialogue'];
  readonly day: number;
  readonly slaveRooms: GameState['slaveRooms'];
  readonly domainInventory: GameState['domainInventory'];
  readonly craftingHistory: GameState['craftingHistory'];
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

export function captureRollback(state: GameState): StateRollback {
  return {
    dungeon: structuredClone(state.dungeon),
    player: structuredClone(state.player),
    city: structuredClone(state.city),
    npcs: state.npcs === undefined ? undefined : structuredClone(state.npcs),
    relations: state.relations === undefined ? undefined : structuredClone(state.relations),
    dialogue: state.dialogue === undefined ? undefined : structuredClone(state.dialogue),
    day: state.day,
    slaveRooms: structuredClone(state.slaveRooms),
    domainInventory: structuredClone(state.domainInventory),
    craftingHistory: structuredClone(state.craftingHistory),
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
  Object.assign(state.dungeon, snapshot.dungeon);
  Object.assign(state.player, snapshot.player);
  Object.assign(state.city, snapshot.city);
  state.npcs = snapshot.npcs;
  state.relations = snapshot.relations;
  state.dialogue = snapshot.dialogue;
  state.day = snapshot.day;
  state.slaveRooms = snapshot.slaveRooms;
  state.domainInventory = snapshot.domainInventory;
  state.craftingHistory = snapshot.craftingHistory;
  state.encyclopedia = snapshot.encyclopedia;
  state.storyFlags = snapshot.storyFlags;
  state.storyClues = snapshot.storyClues;
  state.searchHeat = snapshot.searchHeat;
  state.surface = snapshot.surface;
  state.activeView = snapshot.activeView;
  state.activeTownLocationId = snapshot.activeTownLocationId;
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
}

/** Enveloppe une opération dite « unsafe » : toute exception restaure l'état complet. */
export function runInTransaction<T>(state: GameState, operation: () => T): T {
  const snapshot = captureRollback(state);
  try {
    return operation();
  } catch (error) {
    restoreRollback(state, snapshot);
    throw error;
  }
}
