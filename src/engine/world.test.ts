import { describe, expect, it } from 'vitest';
import { World } from './world.js';

describe('World', () => {
  it('applies mutations through dispatch and sequences events deterministically', () => {
    let id = 0;
    const world = new World({ next: () => `event-${id++}` });

    world.dispatch({ type: 'ADVANCE', ticks: 3 });
    const first = world.dispatch({
      type: 'EMIT_EVENT',
      eventType: 'RAID_START',
      payload: { raidId: 'raid-1' },
    });
    world.dispatch({
      type: 'SET_BLOCKED',
      blocked: { policy: 'soft_pause', reason: 'scene', sourceId: 'scene-1' },
    });

    expect(world.tick).toBe(3);
    expect(first).toMatchObject({ id: 'event-0', tick: 3, sequence: 0 });
    expect(world.events).toEqual([first]);
    expect(world.blocked?.policy).toBe('soft_pause');

    world.dispatch({ type: 'CLEAR_BLOCKED' });
    expect(world.blocked).toBeNull();
  });

  it('rejects invalid time advances without changing the world', () => {
    const world = new World({ next: () => 'event-1' });

    expect(() => world.dispatch({ type: 'ADVANCE', ticks: -1 })).toThrow(RangeError);
    expect(world.tick).toBe(0);
  });
});
