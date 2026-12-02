import { describe, expect, it } from 'vitest';
import { RaidDriver } from './raidDriver.js';
import { World } from './world.js';

describe('RaidDriver', () => {
  it('caps catch-up steps and keeps rendering while softly paused', () => {
    const world = new World({ next: () => 'id' });
    let steps = 0;
    let frames = 0;
    const driver = new RaidDriver(10, () => { steps += 1; }, () => { frames += 1; });

    driver.frame(500, world);
    expect(steps).toBe(8);
    world.dispatch({
      type: 'SET_BLOCKED',
      blocked: { policy: 'soft_pause', reason: 'scene', sourceId: 'scene-1' },
    });
    driver.frame(300, world);

    expect(steps).toBe(8);
    expect(frames).toBe(2);
  });
});
