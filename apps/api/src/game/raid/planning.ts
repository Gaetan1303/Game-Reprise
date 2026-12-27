import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { raiderRoster } from './profileRegistry.js';

export function planRaiderLevelBonuses(
  raiderCount: number,
  threatBudget: number,
  maxLevel: number,
  seed = 0,
): number[] {
  // Keep the planner aligned with the runtime guardrail: a raider is always
  // level 1 at minimum and never exceeds the calculated player/content cap.
  const cappedMaxLevel = Math.max(1, Math.floor(maxLevel));
  const levels = Array.from({ length: raiderCount }, () => 1);
  if (raiderCount <= 0) return [];

  const rng = new SeededRandom(seed);
  let remainingBudget = Math.max(raiderCount, Math.floor(threatBudget));
  for (let index = 0; index < levels.length; index += 1) {
    const remainingRaiders = levels.length - index - 1;
    const highestAffordable = Math.min(
      cappedMaxLevel,
      remainingBudget - remainingRaiders,
    );
    const level = highestAffordable <= 1
      ? 1
      : 1 + Math.floor(rng.next() * highestAffordable);
    levels[index] = level;
    remainingBudget -= level;
  }
  return levels.map((level) => level - 1);
}

export function planRaiderProfileIds(
  raiderCount: number,
  seed: number,
  profileIds: readonly string[] = raiderRoster.map(definition => definition.id),
): string[] {
  if (raiderCount < 0 || !Number.isInteger(raiderCount)) throw new RangeError('Raider count must be a non-negative integer.');
  if (profileIds.length === 0 && raiderCount > 0) throw new RangeError('Cannot plan raiders without a métier class catalogue.');
  const rng = new SeededRandom(seed);
  const planned: string[] = [];
  while (planned.length < raiderCount) {
    planned.push(profileIds[Math.floor(rng.next() * profileIds.length)]!);
    rng.next();
  }
  return planned;
}
