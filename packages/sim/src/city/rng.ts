/** Deterministic RNG channels for the city system, derived from the city seed. */

import { SeededRandom } from '../rng/seeded.js';

export type CityChannel =
  | 'exploration'
  | 'event-choice'
  | 'theft'
  | 'guard'
  | 'purification'
  | 'city-tick'
  | 'world-travel'
  | 'action-event'
  | 'npc-psyche'
  | 'npc-perk'
  | 'suspicion-event';

export interface CityRngSource {
  rngSeed: number;
  rngCounter: number;
}

const CHANNEL_SALT: Record<CityChannel, number> = {
  exploration: 0x1f2e_3d4c,
  'event-choice': 0x2a3b_4c5d,
  theft: 0x3c4d_5e6f,
  guard: 0x4d5e_6f70,
  purification: 0x5e6f_7081,
  'city-tick': 0x6f70_8192,
  'world-travel': 0x3141_5926,
  'action-event': 0x7081_92a3,
  'npc-psyche': 0x81a2_b3c4,
  'npc-perk': 0x92b3_c4d5,
  'suspicion-event': 0xa3c4_d5e6,
};

/** Stable channel RNG: same day, same counter and channel always replay identically. */
export function cityChannelRandom(
  city: CityRngSource,
  channel: CityChannel,
  day: number,
): () => number {
  const rng = new SeededRandom(
    city.rngSeed + Math.imul(day, 7919) + Math.imul(city.rngCounter, 104_729) + CHANNEL_SALT[channel],
  );
  return () => rng.next();
}
