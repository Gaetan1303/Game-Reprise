import { describe, expect, it } from 'vitest';
import { applyEffect, statOf, type Effect } from './effects.js';

describe('effects', () => {
  it('ignores a duplicate effect and excludes expired effects from stats', () => {
    const first: Effect = { kind: 'attack', magnitude: 2, endsAt: 10, stacking: 'ignore' };
    const ignored = applyEffect([first], { ...first, magnitude: 3 });
    const withExpired: Effect[] = [
      ...ignored,
      { kind: 'defense', magnitude: 0.5, endsAt: 2, stacking: 'refresh' },
    ];

    expect(ignored).toEqual([first]);
    expect(statOf(10, 'attack', withExpired, 1)).toBe(20);
    expect(statOf(10, 'defense', withExpired, 2)).toBe(10);
  });
});
