import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { raiderProfiles } from '../../../../../packages/content/src/index.js';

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

export function planRaiderProfileIndexes(raiderCount: number, seed: number): number[] {
  const rng = new SeededRandom(seed);
  const selected: number[] = [];
  while (selected.length < raiderCount) {
    selected.push(Math.floor(rng.next() * raiderProfiles.length));
    rng.next();
  }
  return selected;
}
