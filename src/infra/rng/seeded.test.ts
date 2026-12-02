import { describe, expect, it } from 'vitest';
import { SeededRandom } from './seeded.js';

describe('SeededRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const first = new SeededRandom(42);
    const second = new SeededRandom(42);

    expect(Array.from({ length: 10 }, () => first.next())).toEqual(
      Array.from({ length: 10 }, () => second.next()),
    );
  });

  it('returns values in [0, 1) and rejects invalid seeds', () => {
    const random = new SeededRandom(0);
    const values = Array.from({ length: 100 }, () => random.next());

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(() => new SeededRandom(Number.NaN)).toThrow(RangeError);
  });
});
