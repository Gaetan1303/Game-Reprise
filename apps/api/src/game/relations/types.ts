/**
 * Relations sociales directionnelles entre deux identités du registre Character.
 * Sujet → cible ; les identifiants stables (`you`, `npc-<id>`, `slave-<id>`) sont les seules clés.
 */

export const YOU_CHARACTER_ID = 'you';

export type RelationDimension =
  | 'affinity'
  | 'trust'
  | 'respect'
  | 'attraction'
  | 'fear'
  | 'suspicion'
  | 'familiarity'
  | 'hostility';

export interface RelationDelta {
  dimension: RelationDimension;
  delta: number;
  reason: string;
}

export interface RelationEvent {
  id: string;
  day: number;
  minute: number;
  type:
    | 'encounter'
    | 'conversation'
    | 'gift'
    | 'seduction'
    | 'promise'
    | 'conflict'
    | 'memory'
    | 'power'
    | 'incident'
    | 'suspicion'
    | 'limit'
    | 'quest';
  description: string;
}

export interface RelationPromise {
  id: string;
  day: number;
  description: string;
  fulfilled: boolean;
}

export interface RelationGift {
  id: string;
  day: number;
  item: string;
  reaction: string;
}

export interface RelationConflict {
  id: string;
  day: number;
  description: string;
  resolved: boolean;
}

export interface RelationMemory {
  id: string;
  day: number;
  description: string;
}

/** Relation directionnelle complète ; bornes validées à l'écriture. */
export interface SocialRelation {
  subjectId: string;
  targetId: string;
  affinity: number;
  trust: number;
  respect: number;
  attraction: number;
  fear: number;
  suspicion: number;
  familiarity: number;
  hostility: number;
  firstMetDay: number | null;
  lastInteractionDay: number | null;
  lastInteractionMinute: number | null;
  encounterCount: number;
  discoveredTopics: string[];
  promises: RelationPromise[];
  gifts: RelationGift[];
  conflicts: RelationConflict[];
  memories: RelationMemory[];
  limits: string[];
  questIds: string[];
  events: RelationEvent[];
  /** Dernier palier de suspicion franchi : évite les déclenchements répétés. */
  suspicionTierCrossed: number;
  /** An earned confrontation survives cooling down while combat is unavailable. */
  pendingConfrontation?: 'attack' | 'guard-call';
  /** Le PNJ refuse de vous parler tant que `state.day < lockedUntilDay` (refus, expulsion). `null` = aucun verrou. */
  lockedUntilDay: number | null;
}

/** Instantané persistant dans la sauvegarde ; absent des anciennes. */
export type RelationsSnapshot = Record<string, SocialRelation>;

export function relationKey(subjectId: string, targetId: string): string {
  return `${subjectId}->${targetId}`;
}

export function relationKeyOf(relation: Pick<SocialRelation, 'subjectId' | 'targetId'>): string {
  return relationKey(relation.subjectId, relation.targetId);
}

export const DIMENSION_BOUNDS: Readonly<Record<RelationDimension, { min: number; max: number }>> = {
  affinity: { min: -100, max: 100 },
  trust: { min: 0, max: 100 },
  respect: { min: 0, max: 100 },
  attraction: { min: 0, max: 100 },
  fear: { min: 0, max: 100 },
  suspicion: { min: 0, max: 100 },
  familiarity: { min: 0, max: 100 },
  hostility: { min: 0, max: 100 },
};

const DIMENSION_KEYS = new Set(Object.keys(DIMENSION_BOUNDS));

export function isRelationDimension(value: unknown): value is RelationDimension {
  return typeof value === 'string' && DIMENSION_KEYS.has(value);
}
