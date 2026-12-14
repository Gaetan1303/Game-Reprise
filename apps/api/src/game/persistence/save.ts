import type { GameState } from '../state/types.js';
import { BUILDING_DEFINITIONS, MAX_BUILDING_LEVEL, buildingFor, itemFor } from '../../../../../packages/content/src/index.js';
import { readSnapshot, type SaveSnapshot } from './snapshot.js';
import { isRecord, isInteger } from '../state/validation.js';
import { encodeSaveValue } from './codec.js';
import { MAX_RESEARCH_LEVEL } from '../state/definitions.js';
import { createGameState } from '../state/factory.js';
import { normalizeCharacter, normalizeSlave, normalizePlayer } from './migrations.js';
import { normalizeItemStock } from './saveValidator.js';
import { materialsCap } from '../systems/materials.js';
import { ensureCityState } from '../city/state.js';
import { normalizeSinState } from '../sins/engine.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import {
  syncEncyclopediaKnowledge,
  normalizeEncyclopediaKnowledge,
} from '../encyclopedia/knowledge.js';

export function exportSave(state: GameState): string {
  if (state.activeRaid !== null) {
    throw new Error('Save and load are only available between raids.');
  }
  syncEncyclopediaKnowledge(state);
  const snapshot: SaveSnapshot = {
    format: 'game-reprise-save',
    version: 2,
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
    city: state.city,
    encyclopedia: state.encyclopedia,
    npcs: state.npcs,
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
  return JSON.stringify(snapshot, encodeSaveValue);
}

export function restoreSave(currentState: GameState, serialized: unknown): GameState {
  if (currentState.activeRaid !== null) {
    throw new Error('Finish the active raid before loading a save.');
  }
  const snapshot = readSnapshot(serialized);
  const state = createGameState();
  for (const [slaveId, slave] of snapshot.dungeon.slaves) {
    snapshot.dungeon.slaves.set(slaveId, normalizeSlave(slave));
  }
  if (!(snapshot.dungeon.characters instanceof Map)) {
    snapshot.dungeon.characters = new Map();
  }
  for (const [characterId, character] of snapshot.dungeon.characters) {
    snapshot.dungeon.characters.set(characterId, normalizeCharacter(character));
  }
  for (const slave of snapshot.dungeon.slaves.values()) {
    if (typeof slave.characterId === 'string' && snapshot.dungeon.characters.has(slave.characterId)) {
      continue;
    }
    const type = slave.originRaiderId ? 'raider' : 'unique';
    const characterId = slave.characterId ?? (type === 'raider'
      ? `raider-${slave.originRaiderId}`
      : `unique-${slave.id}`);
    slave.characterId = characterId;
    snapshot.dungeon.characters.set(characterId, {
      id: characterId,
      type,
      essential: false,
      adult: true,
      identity: {
        name: slave.name,
        portrait: slave.portrait ?? '',
        appearance: { portrait: slave.portrait ?? '', traits: [...(slave.physicalTraits ?? [])] },
      },
      factionId: null,
      affiliations: [],
      personality: { temperament: 'unknown', traits: [], qualities: [], flaws: [], fears: [], ambitions: [] },
      beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
      preferences: {
        liked: [...(slave.kinks ?? [])],
        disliked: [...(slave.turnOffs ?? [])],
        social: [],
        relationships: [],
        intimate: true,
      },
      relationships: [],
      status: slave.originRaiderId ? 'enslaved' : 'resident',
      history: [],
      originRaiderId: slave.originRaiderId,
    });
  }
  state.dungeon = snapshot.dungeon;
  state.player = normalizePlayer(snapshot.player);
  // Le registre des Péchés démarre vide sur les vieilles sauvegardes et se normalise sinon.
  state.player.sin = normalizeSinState(snapshot.player.sin, snapshot.day);
  // La chaîne NTR démarre vide sur les vieilles sauvegardes et se normalise sinon.
  state.npcs = normalizeNpcChainSnapshot(snapshot.npcs, snapshot.day);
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
  state.itemStock = normalizeItemStock(snapshot.itemStock, (itemId) => itemFor(itemId) !== undefined);
  // Les matériaux d'une vieille sauvegarde démarrent vides, plafonnés par l'entrepôt.
  snapshot.dungeon.materials = Math.max(
    0,
    Math.min(
      materialsCap(state),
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
  state.pendingDemon = snapshot.pendingDemon ? { ...snapshot.pendingDemon, lustAttack: snapshot.pendingDemon.lustAttack ?? 0 } : null;
  // Old saves migrate into a fresh independent city without touching other fields.
  const city = ensureCityState(state, snapshot.day);
  if (snapshot.city === undefined) {
    city.lastResolvedDay = snapshot.day - 1;
    city.minuteOfDay = 480;
    city.pendingEvent = null;
  } else {
    Object.assign(city, snapshot.city);
  }
  if (snapshot.version === 1 && (state.storyFlags.PROLOGUE_DONE || state.storyFlags.FLAG_KAEL_TAKEN && !state.narrativeStepId || state.storyFlags.TUTORIAL_SKIPPED)) {
    state.storyFlags.PROLOGUE_DONE = true;
    if (state.storyFlags.FLAG_KAEL_TAKEN) {
      state.player.soul.chapter = 2;
      state.player.soul.milestones.push('prologue');
    }
  }
  // Les vieilles sauvegardes démarrent sans connaissance Encyclopédie ; le socle
  // déjà acquis par la partie est recalculé sans toucher au reste de l'état.
  state.encyclopedia = normalizeEncyclopediaKnowledge(snapshot.encyclopedia);
  syncEncyclopediaKnowledge(state);
  state.activeView = snapshot.version === 1 ? 'hero' : 'main-menu';
  state.activeTownLocationId = null;
  state.activeAmenityId = null;
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
  return state;
}
