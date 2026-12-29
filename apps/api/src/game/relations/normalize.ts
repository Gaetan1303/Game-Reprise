import { DIMENSION_BOUNDS, isRelationDimension, relationKeyOf, type RelationDimension, type RelationsSnapshot, type SocialRelation } from './types.js';

const EVENT_TYPES = new Set([
  'encounter', 'conversation', 'gift', 'seduction', 'promise',
  'conflict', 'memory', 'power', 'incident', 'suspicion', 'limit', 'quest',
]);

function clamp(dimension: RelationDimension, value: unknown): number {
  const bounds = DIMENSION_BOUNDS[dimension];
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.max(bounds.min, Math.min(bounds.max, Math.round(numeric)));
}

/**
 * Normalise l'instantané relationnel d'une sauvegarde (vieille ou corrompue) :
 * bornes validées, listes filtrées, clés recomposées depuis les paires.
 */
export function normalizeRelationsSnapshot(raw: unknown): RelationsSnapshot {
  if (raw === undefined || raw === null || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const result: RelationsSnapshot = {};
  for (const entry of Object.values(source)) {
    if (entry === undefined || entry === null || typeof entry !== 'object') continue;
    const candidate = entry as Record<string, unknown>;
    const subjectId = typeof candidate.subjectId === 'string' ? candidate.subjectId : '';
    const targetId = typeof candidate.targetId === 'string' ? candidate.targetId : '';
    if (!subjectId || !targetId || subjectId === targetId) continue;
    const relation: SocialRelation = {
      subjectId,
      targetId,
      affinity: clamp('affinity', candidate.affinity),
      trust: clamp('trust', candidate.trust),
      respect: clamp('respect', candidate.respect),
      attraction: clamp('attraction', candidate.attraction),
      fear: clamp('fear', candidate.fear),
      suspicion: clamp('suspicion', candidate.suspicion),
      familiarity: clamp('familiarity', candidate.familiarity),
      hostility: clamp('hostility', candidate.hostility),
      firstMetDay: typeof candidate.firstMetDay === 'number' ? candidate.firstMetDay : null,
      lastInteractionDay: typeof candidate.lastInteractionDay === 'number' ? candidate.lastInteractionDay : null,
      lastInteractionMinute: typeof candidate.lastInteractionMinute === 'number' ? candidate.lastInteractionMinute : null,
      encounterCount: typeof candidate.encounterCount === 'number' && candidate.encounterCount >= 0 ? Math.floor(candidate.encounterCount) : 0,
      discoveredTopics: Array.isArray(candidate.discoveredTopics) ? candidate.discoveredTopics.filter((t): t is string => typeof t === 'string') : [],
      promises: Array.isArray(candidate.promises) ? candidate.promises.filter((p): p is SocialRelation['promises'][number] =>
        p !== null && typeof p === 'object' && typeof (p as Record<string, unknown>).id === 'string') : [],
      gifts: Array.isArray(candidate.gifts) ? candidate.gifts.filter((g): g is SocialRelation['gifts'][number] =>
        g !== null && typeof g === 'object' && typeof (g as Record<string, unknown>).id === 'string') : [],
      conflicts: Array.isArray(candidate.conflicts) ? candidate.conflicts.filter((c): c is SocialRelation['conflicts'][number] =>
        c !== null && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string') : [],
      memories: Array.isArray(candidate.memories) ? candidate.memories.filter((m): m is SocialRelation['memories'][number] =>
        m !== null && typeof m === 'object' && typeof (m as Record<string, unknown>).id === 'string') : [],
      limits: Array.isArray(candidate.limits) ? candidate.limits.filter((l): l is string => typeof l === 'string') : [],
      questIds: Array.isArray(candidate.questIds) ? candidate.questIds.filter((q): q is string => typeof q === 'string') : [],
      events: Array.isArray(candidate.events)
        ? candidate.events.filter((e): e is SocialRelation['events'][number] =>
            e !== null && typeof e === 'object' && typeof (e as Record<string, unknown>).id === 'string' &&
            EVENT_TYPES.has(String((e as Record<string, unknown>).type)))
        : [],
      suspicionTierCrossed: typeof candidate.suspicionTierCrossed === 'number' ? Math.max(0, Math.min(5, candidate.suspicionTierCrossed)) : 0,
      ...(candidate.pendingConfrontation === 'attack' || candidate.pendingConfrontation === 'guard-call'
        ? { pendingConfrontation: candidate.pendingConfrontation } : {}),
      lockedUntilDay: typeof candidate.lockedUntilDay === 'number' && Number.isFinite(candidate.lockedUntilDay) && candidate.lockedUntilDay >= 0
        ? Math.floor(candidate.lockedUntilDay)
        : null,
    };
    result[relationKeyOf(relation)] = relation;
  }
  void isRelationDimension;
  return result;
}
