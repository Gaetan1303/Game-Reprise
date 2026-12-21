/** Pure exploration math: category weights, draws and abstract resolution rolls. */

import type { CityEventCategory, CityEventDef } from '../../../content/src/city/events.js';
import type { CorruptionPhase } from '../../../domain/src/city.js';
import { cityBaseCategoryWeights } from '../../../content/src/city/events.js';
import { CITY_INFAMY_THEFT_SUCCESS, CITY_INFAMY_THEFT_FAILURE } from '../../../content/src/city/balance.js';

export interface ExplorationContext {
  day: number;
  infamy: number;
  defense: number;
  /** Chaos in percent points (0..100). */
  chaosPoints: number;
  rng: () => number;
}

/** Guard pressure grows with infamy and dungeon defense; rare finds with chaos. */
export function exploreCategoryWeights(context: Omit<ExplorationContext, 'rng'>): Record<CityEventCategory, number> {
  const weights = cityBaseCategoryWeights();
  weights.guard = 10 + Math.floor(context.infamy / 5) + Math.floor(context.defense / 10);
  weights.rare = 5 + Math.floor(context.chaosPoints / 20);
  // Phase 1: people start asking questions, so patrols and checkpoints become likelier.
  if (context.chaosPoints >= 20 && context.chaosPoints < 40) weights.guard += 5;
  return weights;
}

export function normalizeWeights(weights: Record<CityEventCategory, number>): Array<[CityEventCategory, number]> {
  return (Object.entries(weights) as Array<[CityEventCategory, number]>)
    .filter(([, weight]) => weight > 0)
    .sort(([left], [right]) => left.localeCompare(right));
}

export function drawCategory(
  weights: Record<CityEventCategory, number>,
  rng: () => number,
): CityEventCategory {
  const entries = normalizeWeights(weights);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (total <= 0) return 'nothing';
  let roll = rng() * total;
  for (const [category, weight] of entries) {
    roll -= weight;
    if (roll < 0) return category;
  }
  return entries[entries.length - 1]![0];
}

export interface EligibilityContext {
  consumedEventIds: ReadonlySet<string>;
  lastEventDay: Readonly<Record<string, number>>;
  day: number;
  /** Set of effect targets that can still be discovered through this event. */
  discoverableTargetIds: ReadonlySet<string>;
  /** Current corruption phase; when omitted, phase gating is skipped. */
  phase?: CorruptionPhase;
  /** Active chaos seeds; when omitted, `minActiveSeeds` gating is skipped. */
  activeSeeds?: number;
}

export function isEventEligible(event: CityEventDef, context: EligibilityContext): boolean {
  if (event.unique && context.consumedEventIds.has(event.id)) return false;
  const lastDay = context.lastEventDay[event.id];
  if (lastDay !== undefined && context.day - lastDay < 1) return false;
  if (event.phases !== undefined && context.phase !== undefined && !event.phases.includes(context.phase)) {
    return false;
  }
  if (
    event.minActiveSeeds !== undefined &&
    context.activeSeeds !== undefined &&
    context.activeSeeds < event.minActiveSeeds
  ) {
    return false;
  }
  return hasEligibleOutcome(event, context);
}

function hasEligibleOutcome(event: CityEventDef, context: EligibilityContext): boolean {
  return event.choices.some((choice) =>
    choice.effects.every((effect) => {
      if (effect.type !== 'discover') return true;
      return context.discoverableTargetIds.has(effect.targetId);
    }),
  );
}

/**
 * Draws an event within a category; ids are sorted first for reproducibility.
 * Generic: any `{ id, weight }` definition can be drawn (city events, suspicion events…).
 */
export function drawEvent<T extends { readonly id: string; readonly weight: number }>(
  events: readonly T[],
  rng: () => number,
): T | undefined {
  const sorted = [...events].sort((left, right) => left.id.localeCompare(right.id));
  const total = sorted.reduce((sum, event) => sum + Math.max(0, event.weight), 0);
  if (sorted.length === 0 || total <= 0) return undefined;
  let roll = rng() * total;
  for (const event of sorted) {
    roll -= Math.max(0, event.weight);
    if (roll < 0) return event;
  }
  return sorted[sorted.length - 1]!;
}

/** Abstract theft roll, in percent, pivot at stat 5. */
export function theftSuccessChance(espionage: number, defense: number, infamy: number): number {
  return clampPercent(50 + 4 * (espionage - 5) - 0.3 * defense - 0.2 * infamy);
}

export function theftOutcome(
  espionage: number,
  defense: number,
  infamy: number,
  rng: () => number,
): { success: boolean; infamyDelta: number } {
  const success = rng() * 100 < theftSuccessChance(espionage, defense, infamy);
  return {
    success,
    infamyDelta: success ? CITY_INFAMY_THEFT_SUCCESS : CITY_INFAMY_THEFT_FAILURE,
  };
}

export const THEFT_SUCCESS_GOLD = [15, 40] as const;
export const THEFT_SUCCESS_MATERIALS = [1, 3] as const;

/** Abstract guard dialogue roll, in percent. */
export function guardExplainChance(diplomacy: number, infamy: number): number {
  return clampPercent(65 + 4 * (diplomacy - 5) - 0.5 * infamy);
}

export function guardFine(infamy: number): number {
  return 20 + Math.floor(infamy / 5);
}

export function guardOutcome(
  choice: 'explain' | 'pay' | 'slip-away' | 'accept',
  stats: { espionage: number; diplomacy: number },
  infamy: number,
  gold: number,
  rng: () => number,
): {
  released: boolean;
  paid: number;
  sanction: boolean;
  infamyDelta: number;
  detail: string;
} {
  if (choice === 'accept') {
    return {
      released: true,
      paid: 0,
      sanction: true,
      infamyDelta: 5,
      detail: 'You accept the sanction and return to your dungeon for the day.',
    };
  }
  if (choice === 'pay') {
    const fine = guardFine(infamy);
    if (gold < fine) {
      return {
        released: false,
        paid: 0,
        sanction: false,
        infamyDelta: 0,
        detail: `You cannot cover the ${fine} Gold fine.`,
      };
    }
    return { released: true, paid: fine, sanction: false, infamyDelta: 0, detail: `You pay the ${fine} Gold fine.` };
  }
  if (choice === 'explain') {
    const success = rng() * 100 < guardExplainChance(stats.diplomacy, infamy);
    return success
      ? { released: true, paid: 0, sanction: false, infamyDelta: 0, detail: 'Your explanation satisfies the guards.' }
      : { released: false, paid: 0, sanction: false, infamyDelta: 0, detail: 'The guards do not believe you.' };
  }
  const success = rng() * 100 < clampPercent(50 + 4 * (stats.espionage - 5));
  return success
    ? { released: true, paid: 0, sanction: false, infamyDelta: 3, detail: 'You vanish into the alleys.' }
    : { released: false, paid: 0, sanction: false, infamyDelta: 0, detail: 'A hand catches your sleeve.' };
}

function clampPercent(value: number): number {
  return Math.max(10, Math.min(90, value));
}
