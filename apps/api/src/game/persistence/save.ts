import { spiritualLoad } from '../soul/charge.js';
import { restoreUrbanRegistry } from '../urban/registry.js';
import { restoreMissionRegistry } from '../missions/persistence.js';
import { SeededRandom, World, RaidSim, type RaidState } from '../../../../../packages/sim/src/index.js';
import { Domination } from '../../../../../packages/lust/src/domination.js';
import { scenes, allNpcDefinitions } from '../../../../../packages/content/src/index.js';
import { restoreDiscoveredNpcDefinitions } from '../npc/discovery.js';
import { restoreWorld } from '../world/save.js';
import { heritageBattleModifiers } from '../soul/heritages.js';
import type { GameState } from '../state/types.js';
import { BUILDING_DEFINITIONS, MAX_BUILDING_LEVEL, buildingFor, itemFor } from '../../../../../packages/content/src/index.js';
import { readSnapshot, type SaveSnapshot } from './snapshot.js';
import { validateRegion } from '../versus/validate.js';
import { validateRegistry } from '../versus/registry.js';
import { validateWorkforce } from '../workforce/validate.js';
import { isRecord, isInteger } from '../state/validation.js';
import { encodeSaveValue } from './codec.js';
import { TUTORIAL_START_GOLD, MAX_RESEARCH_LEVEL, MANA_PHIAL_ID } from '../state/definitions.js';
import { createGameState } from '../state/factory.js';
import { migrateCharacterRegistry, normalizePlayer } from './migrations.js';
import { normalizeItemStock, normalizeDomainInventory, normalizeCraftingHistory } from './saveValidator.js';
import { craftingItemFor } from '../../../../../packages/content/src/craftingCatalog.js';
import { addMaterials, dungeonMaterials, RAW_MATERIAL_IDS } from '../systems/materials.js';
import { ensureCityState } from '../city/state.js';
import { normalizeSinState } from '../sins/engine.js';
import { normalizeRelationsSnapshot } from '../relations/normalize.js';
import { normalizeProgressionLedger } from '../progression/normalize.js';
import { normalizeDialogueSession } from '../dialogue/normalize.js';
import { normalizeTsunadeDebtState } from '../quests/tsunadeDebtState.js';
import { reconcileTsunadeMarrainePresence } from '../quests/tsunadeDebtBattle.js';
import { syncTsunadeNarrativeFromQuest } from '../quests/tsunadeNarrativeState.js';
import { syncTaverniereNarrativeFromFlags } from '../quests/taverniereNarrativeState.js';
import { syncPrologueNarrativeFromLegacy } from '../quests/prologueNarrativeState.js';
import { registerOwnerlessBladeNarrative } from '../quests/ownerlessBladeNarrative.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { normalizeUrbanBattle } from '../urban/combat.js';
import { migrateLegacyRaiderProfileIndexes } from '../raid/profileRegistry.js';
import {
  syncEncyclopediaKnowledge,
  normalizeEncyclopediaKnowledge,
} from '../encyclopedia/knowledge.js';
import { createEmptyState, normalizeNarrativeRuntimeState } from '../narrative/persistence.js';

/**
 * Les sauvegardes produites avant le rework n'avaient pas de trapPhase :
 * trapEncounter signifiait alors « le piège est le prochain choix du tour ».
 * Si l'ancien moteur l'avait déjà consommé, son occupant ou son journal le
 * prouve ; on reprend alors directement sur l'écran de résultat.
 */
function migrateLegacyTrapPhase(state: GameState, raid: RaidState, events: readonly import('../../../../../packages/sim/src/world.js').DomainEvent[]): void {
  if (raid.trapEncounter === null || Object.hasOwn(raid, 'trapPhase')) return;
  const room = state.dungeon.rooms.get(raid.trapEncounter);
  const traps = room?.occupants.filter((item): item is Extract<typeof item, { kind: 'trap' }> => item.kind === 'trap' && item.armed) ?? [];
  const consumedEventTrapIds = new Set(events.flatMap(event => {
    if (event.type !== 'TRAP_TRIGGERED' || !isRecord(event.payload) || event.payload.roomId !== raid.trapEncounter || typeof event.payload.trapId !== 'string') return [];
    // Les événements récents portent l'identité du Raider. Un autre Raider ne
    // peut jamais justifier la consommation dans cette rencontre.
    if (typeof event.payload.raiderId === 'string' && event.payload.raiderId !== raid.raider.id) return [];
    // Repli explicite pour les journaux antérieurs à l'identité des Raiders.
    return [event.payload.trapId];
  }));
  const consumedTrap = traps.find(trap => trap.lastTriggeredRaiderId === raid.raider.id || consumedEventTrapIds.has(trap.trapId));
  const trap = consumedTrap ?? traps[0];
  const consumed = consumedTrap !== undefined;
  if (trap === undefined) {
    raid.trapEncounter = null;
    raid.trapPhase = undefined;
    raid.inCorridor = true;
    return;
  }
  raid.selectedTrapId = consumed ? trap.id : null;
  raid.trapPhase = consumed ? 'result' : 'selection';
}

export function exportSave(state: GameState): string {
  syncEncyclopediaKnowledge(state);
  const snapshot: SaveSnapshot = {
    format: 'game-reprise-save',
    version: state.storyFlags.PROLOGUE_V04 || state.activeRaid !== null ? 3 : 2,
    versus: state.versus,
    dungeon: { ...state.dungeon, materials: dungeonMaterials(state) },
    materialsVersion: 1,
    materialCursor: state.materialCursor,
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
    domainInventory: state.domainInventory,
    craftingHistory: state.craftingHistory,
    layoutEditing: state.layoutEditing,
    setupComplete: state.setupComplete,
    onboardingStage: state.onboardingStage,
    reconstructionDraft: state.reconstructionDraft,
    reconstructionDifficulty: state.reconstructionDifficulty,
    storyFlags: state.storyFlags,
    storyClues: state.storyClues,
    narrativeStepId: state.narrativeStepId,
    narrative: state.narrative ?? createEmptyState(),
    marketStock: state.marketStock,
    raidEvents: state.raidEvents,
    raidReports: state.raidReports,
    pendingDemon: state.pendingDemon,
    city: state.city,
    missions: state.missions ?? { missions: [] },
    world: state.surface,
    encyclopedia: state.encyclopedia,
    npcs: state.npcs,
    relations: state.relations ?? {},
    progression: state.progression ?? { granted: {}, recent: [], totalGeneral: 0, totalSpecialization: 0, budgetSpent: {} },
    dialogue: state.dialogue ?? null,
    dialogueQueue: state.dialogueQueue ?? [],
    tsunadeDebt: state.tsunadeDebt ?? null,
    urbanCompanionId: state.urbanCompanionId ?? null,
    urbanRegistry: state.urbanRegistry,
    urbanBattle: state.urbanBattle ?? null,
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
  if (state.activeRaid) {
    const { world, rng, domination, sim: _sim, ...raid } = state.activeRaid;
    void _sim;
    snapshot.activeRaid = { ...raid, world: world.snapshot(), rng: rng.snapshot(), domination: domination?.snapshot() ?? null };
  }
  return JSON.stringify(snapshot, encodeSaveValue);
}

export function restoreSave(currentState: GameState, serialized: unknown): GameState {
  const snapshot = readSnapshot(serialized);
  if (snapshot.dungeon.characters instanceof Map) restoreDiscoveredNpcDefinitions(snapshot.dungeon.characters);
  const state = createGameState();
  state.missions = restoreMissionRegistry(snapshot.missions);
  migrateCharacterRegistry(snapshot.dungeon, snapshot.day);
  state.dungeon = snapshot.dungeon;
  state.player = normalizePlayer(snapshot.player);
  state.player.originId = snapshot.player.originId ?? null;
  state.player.appearance = snapshot.player.appearance ?? {
    hair: 'white', eyes: 'violet', complexion: 'pale', style: 'marches', scarVisible: true,
  };
  // Le registre des Péchés démarre vide sur les vieilles sauvegardes et se normalise sinon.
  state.player.sin = normalizeSinState(snapshot.player.sin, snapshot.day);
  // La chaîne NTR démarre vide sur les vieilles sauvegardes et se normalise sinon.
  state.npcs = normalizeNpcChainSnapshot(snapshot.npcs, snapshot.day,
    Object.fromEntries(allNpcDefinitions().map(def => [def.id, def])));
  // Les relations sociales démarrent vides sur les vieilles sauvegardes et se normalisent sinon.
  state.relations = normalizeRelationsSnapshot(snapshot.relations);
  // Le registre de progression démarre vide sur les vieilles sauvegardes et se normalise sinon.
  state.progression = normalizeProgressionLedger(snapshot.progression);
  // Session de dialogue : fermée ou suspendue conservée telle quelle, jamais réactivée au chargement.
  state.dialogue = normalizeDialogueSession(snapshot.dialogue);
  // File des remises narratives : sessions corrompues ignorées, jamais réactivées.
  state.dialogueQueue = Array.isArray(snapshot.dialogueQueue)
    ? snapshot.dialogueQueue.flatMap((entry) => {
        const session = normalizeDialogueSession(entry);
        return session === null ? [] : [session];
      })
    : [];
  state.urbanCompanionId = typeof snapshot.urbanCompanionId === 'string' && state.dungeon.slaves.has(snapshot.urbanCompanionId)
    ? snapshot.urbanCompanionId : null;
  state.urbanRegistry = restoreUrbanRegistry(snapshot.urbanRegistry, state);
  state.urbanBattle = normalizeUrbanBattle(snapshot.urbanBattle, state);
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
  state.itemStock = normalizeItemStock(snapshot.itemStock, (itemId) => itemId === MANA_PHIAL_ID || itemFor(itemId) !== undefined);
  state.domainInventory = normalizeDomainInventory(snapshot.domainInventory, (itemId) => craftingItemFor(itemId) !== undefined, state.dungeon.id);
  state.craftingHistory = normalizeCraftingHistory(snapshot.craftingHistory);
  // Avant le versionnement, les pièges pouvaient déjà partager la réserve.
  // Une sauvegarde de la PR 50 avec des stocks nommés garde ses quantités exactes.
  const legacyStock = snapshot.domainInventory === undefined ||
    (state.craftingHistory.length === 0 && state.domainInventory.stacks.every(stack => stack.definitionId.startsWith('trap:')));
  state.materialCursor = (snapshot.materialCursor ?? dungeonMaterials(state)) % RAW_MATERIAL_IDS.length;
  if (snapshot.materialsVersion === undefined && legacyStock && isInteger(snapshot.dungeon.materials)) {
    addMaterials(state, snapshot.dungeon.materials!);
  }
  state.dungeon.materials = dungeonMaterials(state);
  state.layoutEditing = snapshot.layoutEditing;
  state.setupComplete = snapshot.setupComplete;
  state.onboardingStage = (snapshot.onboardingStage as string | undefined) === 'last-faithful' ? 'first-night' : snapshot.onboardingStage ?? (snapshot.setupComplete ? 'day-one' : 'awakening');
  if (snapshot.reconstructionDraft) state.reconstructionDraft = normalizePlayer(snapshot.reconstructionDraft);
  state.reconstructionDifficulty = snapshot.reconstructionDifficulty;
  state.storyFlags =
    snapshot.storyFlags !== undefined && isRecord(snapshot.storyFlags)
      ? Object.fromEntries(
          Object.entries(snapshot.storyFlags).filter((entry) => typeof entry[1] === 'boolean'),
        )
      : {};
  state.tsunadeDebt = normalizeTsunadeDebtState(snapshot.tsunadeDebt, state.storyFlags);
  state.storyClues =
    snapshot.storyClues !== undefined && isInteger(snapshot.storyClues) ? snapshot.storyClues : 0;
  state.narrativeStepId =
    snapshot.narrativeStepId !== undefined && typeof snapshot.narrativeStepId === 'string'
      ? snapshot.narrativeStepId
      : null;
  state.narrative = normalizeNarrativeRuntimeState(snapshot.narrative);
  state.marketStock = snapshot.marketStock;
  state.raidEvents = snapshot.raidEvents;
  state.raidReports = snapshot.raidReports;
  // Ancien grimoire de départ, avant le premier raid. Respecter les choix explicites.
  if (!state.storyFlags.SPANK_UNPREPARED && state.day === 1 && state.raidReports.size === 0 &&
      state.preparedSpellIds.size === 2 && state.preparedSpellIds.has('ember-bolt') &&
      state.preparedSpellIds.has('mending-light')) {
    state.preparedSpellIds.add('spank');
  }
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
  state.activeView = snapshot.version === 1 ? 'hero' : !state.setupComplete && state.onboardingStage !== 'destiny' ? 'starter-setup' : 'main-menu';
  state.activeTownLocationId = null;
  state.activeAmenityId = null;
  restoreWorld(state, snapshot.world);
  if (snapshot.activeRaid) {
    const { world: worldSnapshot, rng: rngSnapshot, domination, ...raid } = snapshot.activeRaid;
    const legacyIndexes = (raid as typeof raid & { raiderProfileIndexes?: number[] }).raiderProfileIndexes;
    const raiderProfileIds = Array.isArray(raid.raiderProfileIds)
      ? raid.raiderProfileIds
      : migrateLegacyRaiderProfileIndexes(legacyIndexes ?? []);
    const { raiderProfileIndexes, ...stableRaid } = raid as typeof raid & { raiderProfileIndexes?: number[] };
    void raiderProfileIndexes;
    const world = World.restore({ next: state.nextId }, worldSnapshot);
    const rng = SeededRandom.restore(rngSnapshot);
    state.activeRaid = { ...stableRaid, raiderProfileIds, world, rng, sim: new RaidSim(world, state.services.policies, rng, scenes, heritageBattleModifiers(state)), domination: domination ? Domination.restore(domination) : null };
    migrateLegacyTrapPhase(state, state.activeRaid.raid, world.events);
    state.activeView = raid.complete ? 'raid-result' : raid.pendingCapture ? 'capture-resolution' : 'raid';
  }
  if (state.urbanBattle !== null) state.activeView = 'urban-combat';
  state.versus = snapshot.versus;
  validateRegistry(state);
  validateRegion(state);
  validateWorkforce(state);
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
  if (state.storyFlags.PROLOGUE_V04 && !state.storyFlags.V04_EXTENDED_DEFENSES && ['main-menu', 'intro', 'awakening', 'learning'].includes(state.onboardingStage)) {
    state.services.ledger.apply(state.dungeon, TUTORIAL_START_GOLD - 1_000n, 'tutorial-expanded-defense-budget');
    state.storyFlags.V04_EXTENDED_DEFENSES = true;
  }
  // Les sources dépendent des registres normalisés et de l’heure restaurée.
  const load = spiritualLoad(state);
  if (load.violations.length || (load.excess && !state.player.soul.debt)) throw new TypeError('Invalid spiritual load.');
  state.player.soul.resonanceResource = load.resonanceResource.current;
  reconcileTsunadeMarrainePresence(state);
  if (state.tsunadeDebt) syncTsunadeNarrativeFromQuest(state);
  syncTaverniereNarrativeFromFlags(state);
  syncPrologueNarrativeFromLegacy(state);
  registerOwnerlessBladeNarrative();
  return state;
}
