import type { GameState, EncyclopediaKnowledge } from '../state/types.js';
import { hasStoryFlag } from '../systems/narrative.js';
import { TOWN_LOCATION_IDS } from '../dto/town.js';

export { TOWN_LOCATION_IDS };
import {
  ENCYCLOPEDIA_ENTRIES,
  type EncyclopediaCondition,
  type EncyclopediaEntryDef,
} from '../../../../../packages/content/src/index.js';

const RECENT_LIMIT = 48;
const MAX_KNOWLEDGE_LEVEL = 4;

export function createEncyclopediaKnowledge(): EncyclopediaKnowledge {
  return { levels: {}, firstSeenDay: {}, visitedTownLocations: [], recent: [] };
}

export function ensureEncyclopediaKnowledge(state: GameState): EncyclopediaKnowledge {
  if (state.encyclopedia === undefined || state.encyclopedia === null) {
    state.encyclopedia = createEncyclopediaKnowledge();
  }
  return state.encyclopedia;
}

/**
 * Réconcilie la connaissance du joueur avec l'état réel du jeu.
 * Idempotent et monotone : n'enregistre que du savoir déjà acquis par le jeu.
 */
export function syncEncyclopediaKnowledge(state: GameState): void {
  const knowledge = ensureEncyclopediaKnowledge(state);
  if (state.activeTownLocationId !== null && !knowledge.visitedTownLocations.includes(state.activeTownLocationId)) {
    knowledge.visitedTownLocations.push(state.activeTownLocationId);
  }
  for (const entry of ENCYCLOPEDIA_ENTRIES) {
    const level = reachedKnowledgeLevel(state, knowledge, entry);
    const previous = knowledge.levels[entry.id] ?? 0;
    if (level === previous) {
      if (level === 0) {
        knowledge.recent = knowledge.recent.filter((item) => item.id !== entry.id);
      }
      continue;
    }
    // La progression réelle borne toujours la connaissance enregistrée :
    // une sauvegarde falsifiée ne peut pas révéler d'entrée cachée.
    if (level > 0) {
      knowledge.levels[entry.id] = level;
    } else {
      delete knowledge.levels[entry.id];
      knowledge.recent = knowledge.recent.filter((item) => item.id !== entry.id);
    }
    if (level > previous) {
      if (knowledge.firstSeenDay[entry.id] === undefined) {
        knowledge.firstSeenDay[entry.id] = state.day;
      }
      knowledge.recent = [
        { id: entry.id, day: state.day },
        ...knowledge.recent.filter((item) => item.id !== entry.id),
      ].slice(0, RECENT_LIMIT);
    }
  }
}

/** Niveau de connaissance atteint (0 = inconnue, invisible). */
export function reachedKnowledgeLevel(
  state: GameState,
  knowledge: EncyclopediaKnowledge,
  entry: EncyclopediaEntryDef,
): number {
  let level = 0;
  for (let index = 0; index < entry.levels.length && index < MAX_KNOWLEDGE_LEVEL; index += 1) {
    if (isConditionMet(state, knowledge, entry.levels[index]!.condition)) {
      level = index + 1;
    }
  }
  return level;
}

function isConditionMet(
  state: GameState,
  knowledge: EncyclopediaKnowledge,
  condition: EncyclopediaCondition,
): boolean {
  switch (condition.kind) {
    case 'always':
      return true;
    case 'flag':
      return hasStoryFlag(state, condition.flag);
    case 'anyFlag':
      return condition.flags.some((flag) => hasStoryFlag(state, flag));
    case 'spell':
      return state.knownSpellIds.has(condition.spellId);
    case 'building':
      return (state.buildings.get(condition.buildingId) ?? 0) >= (condition.minLevel ?? 1);
    case 'amenity':
      return state.builtAmenities.has(condition.amenityId);
    case 'rank':
      return state.rank >= condition.minRank;
    case 'soulMilestone':
      return state.player.soul.milestones.includes(condition.milestone);
    case 'cityDossier':
      return Object.values(state.city.dossiers).some((dossier) => dossier.targetId === condition.targetId);
    case 'townVisited':
      return knowledge.visitedTownLocations.includes(condition.locationId);
    case 'monsterPlaced':
      return placedMonsters(state).some((monster) => monster.monsterId === condition.monsterId);
    case 'monsterEvolution':
      return placedMonsters(state).some((monster) => monster.evolutionId === condition.evolutionId);
    case 'raidFought':
      return state.raidReports.size > 0;
    case 'raiderClassSeen':
      return [...state.raidReports.values()].some((report) =>
        report.defeatedRaiders.some((raider) => raider.image.includes(`/classes/${condition.classId}/`)),
      );
    case 'any':
      return condition.conditions.some((item) => isConditionMet(state, knowledge, item));
    case 'all':
      return condition.conditions.every((item) => isConditionMet(state, knowledge, item));
  }
}

function placedMonsters(state: GameState): { monsterId: string; evolutionId: string | null }[] {
  const monsters: { monsterId: string; evolutionId: string | null }[] = [];
  for (const room of state.dungeon.rooms.values()) {
    for (const occupant of room.occupants) {
      if (occupant.kind === 'monster') {
        monsters.push({ monsterId: occupant.monsterId, evolutionId: occupant.evolutionId });
      }
    }
  }
  return monsters;
}

/** Normalise la connaissance d'une sauvegarde : champs inconnus ignorés, jamais trusts. */
export function normalizeEncyclopediaKnowledge(value: unknown): EncyclopediaKnowledge {
  const knowledge = createEncyclopediaKnowledge();
  if (typeof value !== 'object' || value === null) {
    return knowledge;
  }
  const record = value as Record<string, unknown>;
  const knownEntryIds = new Set(ENCYCLOPEDIA_ENTRIES.map((entry) => entry.id));
  const knownLocationIds = new Set<string>(TOWN_LOCATION_IDS);
  if (typeof record.levels === 'object' && record.levels !== null) {
    for (const [id, level] of Object.entries(record.levels as Record<string, unknown>)) {
      if (knownEntryIds.has(id) && Number.isInteger(level) && (level as number) >= 1 && (level as number) <= MAX_KNOWLEDGE_LEVEL) {
        knowledge.levels[id] = level as number;
      }
    }
  }
  if (typeof record.firstSeenDay === 'object' && record.firstSeenDay !== null) {
    for (const [id, day] of Object.entries(record.firstSeenDay as Record<string, unknown>)) {
      if (knownEntryIds.has(id) && Number.isInteger(day) && (day as number) >= 1) {
        knowledge.firstSeenDay[id] = day as number;
      }
    }
  }
  if (Array.isArray(record.visitedTownLocations)) {
    for (const locationId of record.visitedTownLocations) {
      if (typeof locationId === 'string' && knownLocationIds.has(locationId)) {
        knowledge.visitedTownLocations.push(locationId);
      }
    }
  }
  if (Array.isArray(record.recent)) {
    for (const item of record.recent) {
      if (
        typeof item === 'object' && item !== null &&
        knownEntryIds.has((item as Record<string, unknown>).id as string) &&
        Number.isInteger((item as Record<string, unknown>).day) &&
        ((item as Record<string, unknown>).day as number) >= 1
      ) {
        knowledge.recent.push({ id: (item as Record<string, unknown>).id as string, day: (item as Record<string, unknown>).day as number });
      }
    }
    knowledge.recent = knowledge.recent.slice(0, RECENT_LIMIT);
  }
  return knowledge;
}
