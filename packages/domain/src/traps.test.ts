import { describe, expect, it } from 'vitest';
import { trapOf, type TrapFamily } from './traps.js';
import type { RaidActor } from './models.js';

const families: TrapFamily[] = ['mechanical', 'alchemy', 'monster', 'physical', 'magic', 'lust'];

function raider(): RaidActor {
  return { hp: 100, maxHp: 100, damage: 5, lust: 0, maxLust: 100, traits: [],
    resistances: { damage: 50, lust: 20, control: 0 }, statuses: [], exp: 0, gold: 0n };
}

describe('Trap family contract', () => {
  it.each(families)('resolves %s through the shared resistance rule', family => {
    const target = raider();
    const trap = trapOf({ id: `test:${family}`, family, tags: [], visualTags: [], effect: 'damage', magnitude: 20, durationTicks: 0 });
    expect(trap.family).toBe(family);
    expect(trap.resolve(target, 1)).toEqual({ effect: 'damage', magnitude: 10, resistance: 50 });
    expect(target.hp).toBe(90);
  });

  it('uses the existing lust and status gauges', () => {
    const target = raider();
    trapOf({ id: 'lust', family: 'lust', tags: [], visualTags: [], effect: 'lust', magnitude: 20, durationTicks: 0 }).resolve(target, 1);
    trapOf({ id: 'slow', family: 'magic', tags: [], visualTags: [], effect: 'slow', magnitude: 2, durationTicks: 3 }).resolve(target, 1);
    expect(target.lust).toBe(16);
    expect(target.statuses).toEqual([{ id: 'slow', magnitude: 2, endsAt: 4 }]);
  });
});
