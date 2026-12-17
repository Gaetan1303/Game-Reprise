import { returnMinutes } from '../world/rules.js';
import type { GameState } from '../state/types.js';
import {
  CITY_CLOCK_CLOSE_MINUTE,
  CITY_CLOCK_OPEN_MINUTE,
  CITY_RECEIPT_LIMIT,
  createCityState,
  cityStageOf,
  type CityState,
} from '../../../../../packages/domain/src/city.js';

/** City-layer business error; the server maps it to a 400 with `{ error }`. */
export class CityError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CityError';
    this.code = code;
  }
}

/** Initializes or migrates the city layer of a game state (old saves included). */
export function ensureCityState(state: GameState, day = state.day): CityState {
  if (state.city === undefined || state.city === null) {
    state.city = createCityState(day, day - 1);
  }
  return state.city;
}

export function resetCityClock(city: CityState): void {
  city.minuteOfDay = CITY_CLOCK_OPEN_MINUTE;
  city.infamyIncidentToday = false;
  city.pendingEvent = null;
}

export function consumeDayMinutes(state: GameState, minutes: number, returnTrip = returnMinutes(state.surface)): void {
  consumeCityMinutes(state.city, minutes, returnTrip);
}

export function consumeCityMinutes(city: CityState, minutes: number, returnTrip = 0): void {
  if (!Number.isSafeInteger(minutes) || minutes < 0 || !Number.isSafeInteger(returnTrip) || returnTrip < 0) {
    throw new CityError('CITY_TIME_INVALID', 'Invalid time cost.');
  }
  if (city.minuteOfDay + minutes + returnTrip > CITY_CLOCK_CLOSE_MINUTE) {
    throw new CityError(
      'CITY_TIME_EXHAUSTED',
      returnTrip > 0 ? 'Gardez assez de temps pour rentrer avant la nuit.' : 'The town is closing for the day.',
    );
  }
  city.minuteOfDay += minutes;
}

export function pushCityLog(
  city: CityState,
  day: number,
  type: string,
  message: string,
  nextId: () => string,
): void {
  city.history.push({
    id: nextId(),
    day,
    minute: city.minuteOfDay,
    type,
    message,
  });
  if (city.history.length > 200) {
    city.history.splice(0, city.history.length - 200);
  }
}

export function cityStage(city: Pick<CityState, 'chaosBp'>): ReturnType<typeof cityStageOf> {
  return cityStageOf(city.chaosBp);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(',')}}`;
}

export function cityCommandFingerprint(
  actionId: string,
  payload: Readonly<Record<string, unknown>>,
): string {
  const rest: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(payload)) {
    if (key !== 'requestId' && key !== 'expectedRevision' && item !== undefined) {
      rest[key] = item;
    }
  }
  return stableStringify({ actionId, payload: rest });
}

export interface CityReceiptCheck {
  replayed: boolean;
}

/**
 * Receipt protocol: same id + same payload = replay without effect; same id with a
 * different payload is refused; stale revisions are refused before mutation.
 */
export function checkCityReceipt(
  city: CityState,
  requestId: string,
  fingerprint: string,
  expectedRevision: number | undefined,
): CityReceiptCheck {
  const existing = city.receipts.find((receipt) => receipt.requestId === requestId);
  if (existing !== undefined) {
    if (existing.fingerprint !== fingerprint) {
      throw new CityError(
        'CITY_REPLAY_MISMATCH',
        'This request id was already used with a different payload.',
      );
    }
    return { replayed: true };
  }
  if (typeof expectedRevision === 'number' && expectedRevision !== city.revision) {
    throw new CityError(
      'CITY_STALE_REVISION',
      'The city state changed since this action was prepared; refresh and retry.',
    );
  }
  return { replayed: false };
}

export function recordCityReceipt(
  city: CityState,
  requestId: string,
  fingerprint: string,
): void {
  city.receipts.push({ requestId, fingerprint, revision: city.revision });
  if (city.receipts.length > CITY_RECEIPT_LIMIT) {
    city.receipts.splice(0, city.receipts.length - CITY_RECEIPT_LIMIT);
  }
}
