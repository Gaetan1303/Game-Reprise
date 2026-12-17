import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { raiderProfiles } from '../../../../../packages/content/src/index.js';

export function planRaiderLevelBonuses(
  raiderCount: number,
  threatBudget: number,
  maxLevel: number,
): number[] {
  // Keep the planner aligned with the runtime guardrail: a raider is always
  // level 1 at minimum and never exceeds the calculated player/content cap.
  const cappedMaxLevel = Math.max(1, Math.floor(maxLevel));
  const levels = Array.from({ length: raiderCount }, () => 1);
  let remaining = Math.max(0, Math.floor(threatBudget) - raiderCount);
  let nextIndex = 0;
  while (remaining > 0) {
    const availableIndex = levels.findIndex(
      (level, offset) => offset >= nextIndex && level < cappedMaxLevel,
    );
    const wrappedIndex = availableIndex === -1
      ? levels.findIndex((level) => level < cappedMaxLevel)
      : availableIndex;
    if (wrappedIndex === -1) break;
    levels[wrappedIndex] = levels[wrappedIndex]! + 1;
    remaining -= 1;
    nextIndex = (wrappedIndex + 1) % levels.length;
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
