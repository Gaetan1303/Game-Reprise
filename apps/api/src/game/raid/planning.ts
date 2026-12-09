import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { raiderProfiles } from '../../../../../packages/content/src/index.js';

export function planRaiderLevelBonuses(
  raiderCount: number,
  threatBudget: number,
  maxLevel: number,
): number[] {
  const levels = Array.from({ length: raiderCount }, () => 1);
  let remaining = Math.max(0, Math.floor(threatBudget) - raiderCount);
  let nextIndex = 0;
  while (remaining > 0) {
    const availableIndex = levels.findIndex(
      (level, offset) => offset >= nextIndex && level < maxLevel,
    );
    const wrappedIndex = availableIndex === -1
      ? levels.findIndex((level) => level < maxLevel)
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
