import type { GameState } from '../state/types.js';
import { syncSuspicionTier } from './suspicion.js';
import {
  DIMENSION_BOUNDS,
  YOU_CHARACTER_ID,
  isRelationDimension,
  relationKey,
  type RelationDelta,
  type RelationDimension,
  type RelationEvent,
  type RelationsSnapshot,
  type SocialRelation,
} from './types.js';

/** Journal borné : les événements relationnels les plus récents gagnent. */
const MAX_EVENTS = 120;

function emptyRelation(subjectId: string, targetId: string): SocialRelation {
  return {
    subjectId,
    targetId,
    affinity: 0,
    trust: 0,
    respect: 0,
    attraction: 0,
    fear: 0,
    suspicion: 0,
    familiarity: 0,
    hostility: 0,
    firstMetDay: null,
    lastInteractionDay: null,
    lastInteractionMinute: null,
    encounterCount: 0,
    discoveredTopics: [],
    promises: [],
    gifts: [],
    conflicts: [],
    memories: [],
    limits: [],
    questIds: [],
    events: [],
    suspicionTierCrossed: 0,
    lockedUntilDay: null,
  };
}

function clampDimension(dimension: RelationDimension, value: number): number {
  const bounds = DIMENSION_BOUNDS[dimension];
  return Math.max(bounds.min, Math.min(bounds.max, Math.round(value)));
}

/**
 * Instantané relationnel ; absent des très vieilles sauvegardes.
 * Amorce paresseuse : les relations You→PNJ héritent de `city.relationships`
 * (connaissance→familiarité, confiance→confiance, affinité→affinité, suspicion→suspicion)
 * pour ne jamais dupliquer ni réinitialiser les jauges existantes.
 */
export function ensureRelations(state: GameState): RelationsSnapshot {
  if (state.relations === undefined || state.relations === null) {
    state.relations = {};
  }
  return state.relations;
}

function seedFromCityRelationships(state: GameState, relation: SocialRelation): void {
  const cityRelation = state.city?.relationships?.[relation.targetId];
  if (cityRelation === undefined || relation.firstMetDay !== null) return;
  relation.familiarity = clampDimension('familiarity', cityRelation.knowledge ?? 0);
  relation.trust = clampDimension('trust', cityRelation.trust ?? 0);
  relation.affinity = clampDimension('affinity', cityRelation.affinity ?? 0);
  relation.suspicion = clampDimension('suspicion', cityRelation.suspicion ?? 0);
  relation.firstMetDay = state.city?.dossiers?.[relation.targetId]?.discoveredDay ?? null;
}

export function getRelation(state: GameState, subjectId: string, targetId: string): SocialRelation | undefined {
  return ensureRelations(state)[relationKey(subjectId, targetId)];
}

/** Crée la relation au premier contact et l'amorce depuis les données existantes. */
export function ensureRelation(state: GameState, subjectId: string, targetId: string): SocialRelation {
  const snapshot = ensureRelations(state);
  const key = relationKey(subjectId, targetId);
  let relation = snapshot[key];
  if (relation === undefined) {
    relation = emptyRelation(subjectId, targetId);
    snapshot[key] = relation;
    if (subjectId === YOU_CHARACTER_ID) {
      seedFromCityRelationships(state, relation);
    }
  }
  return relation;
}

export function applyRelationDelta(state: GameState, subjectId: string, targetId: string, delta: RelationDelta): void {
  if (!isRelationDimension(delta.dimension)) {
    throw new Error(`Dimension de relation inconnue : ${String(delta.dimension)}.`);
  }
  const relation = ensureRelation(state, subjectId, targetId);
  relation[delta.dimension] = clampDimension(delta.dimension, relation[delta.dimension] + delta.delta);
  if (delta.dimension === 'suspicion' && delta.delta < 0) {
    // Une suspicion qui retombe rouvre les paliers : ils pourront se redéclencher.
    syncSuspicionTier(relation);
  }
}

export function pushRelationEvent(state: GameState, relation: SocialRelation, event: Omit<RelationEvent, 'id'>, nextId: () => string): RelationEvent {
  const full: RelationEvent = { ...event, id: nextId() };
  relation.events.push(full);
  if (relation.events.length > MAX_EVENTS) {
    relation.events.splice(0, relation.events.length - MAX_EVENTS);
  }
  return full;
}

/** Enregistre une rencontre (premier contact inclus) sans doubler les jauges. */
export function recordEncounter(state: GameState, subjectId: string, targetId: string, description: string, nextId: () => string): SocialRelation {
  const relation = ensureRelation(state, subjectId, targetId);
  if (relation.firstMetDay === null) {
    relation.firstMetDay = state.day;
  }
  relation.encounterCount += 1;
  relation.lastInteractionDay = state.day;
  relation.lastInteractionMinute = state.city?.minuteOfDay ?? null;
  pushRelationEvent(state, relation, { day: state.day, minute: state.city?.minuteOfDay ?? 0, type: 'encounter', description }, nextId);
  return relation;
}

export function recordInteraction(state: GameState, relation: SocialRelation, type: RelationEvent['type'], description: string, nextId: () => string): void {
  relation.lastInteractionDay = state.day;
  relation.lastInteractionMinute = state.city?.minuteOfDay ?? null;
  pushRelationEvent(state, relation, { day: state.day, minute: state.city?.minuteOfDay ?? 0, type, description }, nextId);
}

/** Note un cadeau offert (journal borné) pour l'historique relationnel. */
export function recordGift(state: GameState, relation: SocialRelation, item: string, reaction: string, nextId: () => string): void {
  relation.gifts.push({ id: nextId(), day: state.day, item, reaction });
  if (relation.gifts.length > MAX_EVENTS) {
    relation.gifts.splice(0, relation.gifts.length - MAX_EVENTS);
  }
}

/** Compatibilité export : `state.relations` entre dans le snapshot de sauvegarde. */
export function relationsForSave(state: GameState): RelationsSnapshot {
  return ensureRelations(state);
}
