/** City system: canonical business types, constants and invariants. */

export type CityMode = 'independent' | 'conquest-ready' | 'governed' | 'contested';

export type CityStage =
  | 'healthy'
  | 'whispers'
  | 'influence'
  | 'unstable'
  | 'collapse'
  | 'ready';

export type CityRelationshipStatus =
  | 'unknown'
  | 'acquaintance'
  | 'ally'
  | 'partner'
  | 'hostile'
  | 'declined';

export type CitySeedStatus = 'dormant' | 'active' | 'purified';

export interface CitySeedState {
  id: string;
  plantedDay: number;
  status: CitySeedStatus;
}

export interface CityDossier {
  id: string;
  kind: 'character' | 'enemy';
  targetId: string;
  discoveredDay: number;
  source: 'explore' | 'infiltrate';
}

export type CityRelationshipStat = 'knowledge' | 'trust' | 'affinity' | 'suspicion';

export interface CityRelationship {
  knowledge: number;
  trust: number;
  affinity: number;
  suspicion: number;
  status: CityRelationshipStatus;
}

export interface CityAdventureState {
  adventureId: string;
  characterId: string;
  currentNodeId: string;
  status: 'active' | 'completed' | 'declined' | 'abandoned';
  visitedNodeIds: string[];
  resolvedChoiceIds: string[];
}

export interface CityEventInstance {
  id: string;
  definitionId: string;
  day: number;
  minute: number;
  status: 'pending';
  /** When a guard roll fails softly, only these choices remain available. */
  narrowedChoices?: readonly string[];
}

export interface CityGovernanceState {
  legitimacy: number;
  resistance: number;
  lastDirectiveDay: number | null;
}

export interface CityLogEntry {
  id: string;
  day: number;
  minute: number;
  type: string;
  message: string;
}

export interface CityCommandReceipt {
  requestId: string;
  fingerprint: string;
  revision: number;
}

export interface CityState {
  schemaVersion: 1;
  revision: number;
  minuteOfDay: number;
  lastResolvedDay: number | null;
  rngSeed: number;
  rngCounter: number;
  /** Basis points of chaos: 0..10000, 100 bp = 1 %, for centi-point precision. */
  chaosBp: number;
  defense: number;
  religion: number;
  infamy: number;
  stability: number;
  mode: CityMode;
  seeds: CitySeedState[];
  dossiers: Record<string, CityDossier>;
  adventures: Record<string, CityAdventureState>;
  relationships: Record<string, CityRelationship>;
  pendingEvent: CityEventInstance | null;
  consumedEventIds: string[];
  lastEventDay: Record<string, number>;
  reachedStages: CityStage[];
  blockedUntilDay: number | null;
  infamyIncidentToday: boolean;
  governance: CityGovernanceState | null;
  history: CityLogEntry[];
  receipts: CityCommandReceipt[];
}

export type CityEffect =
  | { type: 'gold'; amount: bigint }
  | { type: 'materials'; amount: number }
  | { type: 'infamy'; delta: number }
  /** Chaos in basis points (100 bp = 1 %); clamped to 0..CITY_CHAOS_MAX_BP when applied. */
  | { type: 'chaos'; deltaBp: number }
  /** Souillure d'un péché (`sinId` valide au sens de SIN_IDS, vérifié à l'application). */
  | { type: 'taint'; sinId: string; amount: number }
  | { type: 'discover'; targetId: string; kind: 'character' | 'enemy' }
  | { type: 'relationship'; characterId: string; stat: CityRelationshipStat; delta: number }
  | { type: 'relationshipStatus'; characterId: string; status: CityRelationshipStatus }
  | { type: 'log'; message: string };

export type CityCondition =
  | { kind: 'relationship'; characterId: string; stat: 'knowledge' | 'trust' | 'affinity'; min: number };

export const CITY_CLOCK_OPEN_MINUTE = 480;
export const CITY_CLOCK_CLOSE_MINUTE = 1200;

export const CITY_DEFENSE_BASE = 40;
export const CITY_RELIGION_BASE = 50;

export const CITY_CHAOS_MAX_BP = 10_000;
export const CITY_STAGE_THRESHOLDS_BP: readonly number[] = [2_000, 4_000, 6_000, 8_000, 10_000];

export const CITY_STAGES: readonly CityStage[] = [
  'healthy',
  'whispers',
  'influence',
  'unstable',
  'collapse',
  'ready',
];

export const CITY_MAX_SEEDS = 5;
export const CITY_MAX_PLANTS_PER_DAY = 2;
export const CITY_SEED_PRODUCTION_BP = 200;

export const CITY_HISTORY_LIMIT = 200;
export const CITY_RECEIPT_LIMIT = 256;

export const CITY_DEFAULT_RELATIONSHIP: CityRelationship = Object.freeze({
  knowledge: 0,
  trust: 0,
  affinity: 0,
  suspicion: 0,
  status: 'unknown' as CityRelationshipStatus,
});

export function cityStageOf(chaosBp: number): CityStage {
  const chaos = Math.max(0, Math.min(CITY_CHAOS_MAX_BP, Math.round(chaosBp)));
  if (chaos >= 10_000) return 'ready';
  if (chaos >= 8_000) return 'collapse';
  if (chaos >= 6_000) return 'unstable';
  if (chaos >= 4_000) return 'influence';
  if (chaos >= 2_000) return 'whispers';
  return 'healthy';
}

/**
 * Narrative corruption phase, coarser than CityStage.
 * 0 calm · 1 early corruption (people investigate, drift from their faith)
 * 2 intermediate (people carry out the hero's seeds and Sin) · 3 the city has fallen.
 */
export type CorruptionPhase = 0 | 1 | 2 | 3;

/** Single tuning table: which fine-grained stages belong to which phase. */
export const CORRUPTION_PHASE_BY_STAGE: Readonly<Record<CityStage, CorruptionPhase>> = Object.freeze({
  healthy: 0,
  whispers: 1,
  influence: 2,
  unstable: 2,
  collapse: 3,
  ready: 3,
});

export function corruptionPhaseOf(chaosBp: number, mode?: CityMode): CorruptionPhase {
  if (mode === 'governed' || mode === 'contested' || mode === 'conquest-ready') return 3;
  return CORRUPTION_PHASE_BY_STAGE[cityStageOf(chaosBp)];
}

/** The player action that may spawn a city event. `explore` is the walk itself. */
export type CityEventOrigin = 'explore' | 'diplomacy' | 'infiltration' | 'dungeon' | 'corruption' | 'other';

export function clampIndicator(value: number, max = 100): number {
  return Math.max(0, Math.min(max, Math.round(value)));
}

export function clampRelationshipValue(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function createCityState(day: number, lastResolvedDay: number | null = null): CityState {
  return {
    schemaVersion: 1,
    revision: 0,
    minuteOfDay: CITY_CLOCK_OPEN_MINUTE,
    lastResolvedDay,
    rngSeed: 0x63697479,
    rngCounter: 0,
    chaosBp: 0,
    defense: CITY_DEFENSE_BASE,
    religion: CITY_RELIGION_BASE,
    infamy: 0,
    stability: 100,
    mode: 'independent',
    seeds: [],
    dossiers: {},
    adventures: {},
    relationships: {},
    pendingEvent: null,
    consumedEventIds: [],
    lastEventDay: {},
    reachedStages: [],
    blockedUntilDay: null,
    infamyIncidentToday: false,
    governance: null,
    history: [],
    receipts: [],
  };
}

export function relationshipOf(
  city: Pick<CityState, 'relationships'>,
  characterId: string,
): CityRelationship {
  return city.relationships[characterId] ?? { ...CITY_DEFAULT_RELATIONSHIP };
}

export function cityBlocked(city: Pick<CityState, 'blockedUntilDay'>, day: number): boolean {
  return city.blockedUntilDay !== null && city.blockedUntilDay >= day;
}

export function cityMinutesLeft(city: Pick<CityState, 'minuteOfDay'>): number {
  return Math.max(0, CITY_CLOCK_CLOSE_MINUTE - city.minuteOfDay);
}

export function formatCityClock(minuteOfDay: number): string {
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function formatCityDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest}`;
}

/** Deep structural validation used before a snapshot replaces the live state. */
export function validateCityState(value: unknown): CityState {
  if (!isPlainObject(value)) {
    throw new TypeError('City state must be an object.');
  }
  const city = value as Record<string, unknown>;
  if (city.schemaVersion !== 1) {
    throw new TypeError('City state has an unsupported schema version.');
  }
  for (const field of [
    'revision',
    'minuteOfDay',
    'rngSeed',
    'rngCounter',
    'chaosBp',
    'defense',
    'religion',
    'infamy',
    'stability',
  ] as const) {
    if (!Number.isInteger(city[field])) {
      throw new TypeError(`City state field "${field}" must be an integer.`);
    }
  }
  const typed = value as unknown as CityState;
  if (typed.minuteOfDay < CITY_CLOCK_OPEN_MINUTE || typed.minuteOfDay > CITY_CLOCK_CLOSE_MINUTE) {
    throw new TypeError('City clock is outside the urban window.');
  }
  if (
    (typed.chaosBp < 0 || typed.chaosBp > CITY_CHAOS_MAX_BP) ||
    (typed.defense < 0 || typed.defense > 100) ||
    (typed.religion < 0 || typed.religion > 100) ||
    (typed.infamy < 0 || typed.infamy > 100) ||
    (typed.stability < 0 || typed.stability > 100)
  ) {
    throw new TypeError('City indicators are out of bounds.');
  }
  if (
    city.mode !== 'independent' &&
    city.mode !== 'conquest-ready' &&
    city.mode !== 'governed' &&
    city.mode !== 'contested'
  ) {
    throw new TypeError('City mode is unknown.');
  }
  if (!Array.isArray(city.seeds) || !Array.isArray(city.receipts) || !Array.isArray(city.history)) {
    throw new TypeError('City collections are invalid.');
  }
  if (!isPlainObject(city.dossiers) || !isPlainObject(city.adventures) || !isPlainObject(city.relationships)) {
    throw new TypeError('City records are invalid.');
  }
  if (city.pendingEvent !== null && !isPlainObject(city.pendingEvent)) {
    throw new TypeError('City pending event is invalid.');
  }
  if (
    city.lastResolvedDay !== null &&
    city.lastResolvedDay !== undefined &&
    !Number.isInteger(city.lastResolvedDay)
  ) {
    throw new TypeError('City last resolved day must be an integer or null.');
  }
  if (
    city.blockedUntilDay !== null &&
    city.blockedUntilDay !== undefined &&
    !Number.isInteger(city.blockedUntilDay)
  ) {
    throw new TypeError('City block marker must be an integer or null.');
  }
  if (city.governance !== null && city.governance !== undefined && !isPlainObject(city.governance)) {
    throw new TypeError('City governance is invalid.');
  }
  const normalized = { ...typed };
  normalized.seeds = (city.seeds as unknown[]).filter(
    (seed): seed is CitySeedState =>
      isPlainObject(seed) &&
      typeof (seed as Record<string, unknown>).id === 'string' &&
      Number.isInteger((seed as Record<string, unknown>).plantedDay) &&
      ((seed as Record<string, unknown>).status === 'dormant' ||
        (seed as Record<string, unknown>).status === 'active' ||
        (seed as Record<string, unknown>).status === 'purified'),
  );
  normalized.consumedEventIds = Array.isArray(city.consumedEventIds)
    ? (city.consumedEventIds as unknown[]).filter((id): id is string => typeof id === 'string')
    : [];
  normalized.lastEventDay = isPlainObject(city.lastEventDay)
    ? Object.fromEntries(
        Object.entries(city.lastEventDay as Record<string, unknown>).filter(
          (entry): entry is [string, number] =>
            typeof entry[0] === 'string' && Number.isInteger(entry[1]),
        ),
      )
    : {};
  normalized.reachedStages = Array.isArray(city.reachedStages)
    ? (city.reachedStages as unknown[]).filter(
        (stage): stage is CityStage => CITY_STAGES.includes(stage as CityStage),
      )
    : [];
  normalized.history = (typed.history as unknown[]).slice(-CITY_HISTORY_LIMIT) as CityLogEntry[];
  normalized.receipts = (typed.receipts as unknown[]).slice(-CITY_RECEIPT_LIMIT) as CityCommandReceipt[];
  return normalized;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
