/** Action-driven city events: which player actions can spawn an event, and which one. */

import type { CityEventDef } from '../../../content/src/city/events.js';
import type { CityEventOrigin, CorruptionPhase } from '../../../domain/src/city.js';
import { cityEventsForOrigin } from '../../../content/src/city/events.js';
import { drawEvent, isEventEligible, type EligibilityContext } from './exploration.js';

/**
 * Chance, in percent, that an action spawns an event, per corruption phase.
 * The city reacts more as the corruption grows. At phase 0 it lives quietly: only the
 * hero's own infiltration and seed-planting can produce an event (a 0 means "none exists").
 */
export const ACTION_EVENT_CHANCE: Readonly<
  Record<Exclude<CityEventOrigin, 'explore'>, readonly [number, number, number, number]>
> = Object.freeze({
  diplomacy: [0, 30, 40, 40],
  infiltration: [15, 35, 45, 45],
  corruption: [30, 50, 60, 0],
  dungeon: [0, 25, 35, 40],
  other: [0, 15, 20, 20],
});

export function actionEventChance(
  origin: Exclude<CityEventOrigin, 'explore'>,
  phase: CorruptionPhase,
): number {
  return ACTION_EVENT_CHANCE[origin][phase];
}

/**
 * Draws the event an action spawns, or `undefined` when the action passes quietly.
 * Consumes two rolls from `rng` (chance, then pick) so replays stay deterministic.
 */
export function drawActionEvent(
  origin: Exclude<CityEventOrigin, 'explore'>,
  context: EligibilityContext & { phase: CorruptionPhase },
  rng: () => number,
): CityEventDef | undefined {
  const chanceRoll = rng() * 100;
  const pickRoll = rng();
  if (chanceRoll >= actionEventChance(origin, context.phase)) return undefined;
  const pool = cityEventsForOrigin(origin).filter((event) => isEventEligible(event, context));
  return drawEvent(pool, () => pickRoll);
}
