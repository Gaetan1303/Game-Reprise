import type { World } from './world.js';

export const MAX_FRAME_DELTA_MS = 500;
export const MAX_STEPS_PER_FRAME = 8;

export class RaidDriver {
  private accumulator = 0;

  constructor(
    private readonly stepDurationMs: number,
    private readonly step: () => void,
    private readonly onFrame: () => void,
  ) {
    if (!Number.isFinite(stepDurationMs) || stepDurationMs <= 0) {
      throw new RangeError('Step duration must be positive');
    }
  }

  frame(deltaMs: number, world: World): void {
    this.onFrame();
    if (world.blocked !== null) {
      this.accumulator = 0;
      return;
    }

    this.accumulator += Math.min(Math.max(deltaMs, 0), MAX_FRAME_DELTA_MS);
    for (let count = 0; count < MAX_STEPS_PER_FRAME; count += 1) {
      if (this.accumulator < this.stepDurationMs || world.blocked !== null) {
        break;
      }
      this.step();
      this.accumulator -= this.stepDurationMs;
    }
    if (world.blocked !== null) {
      this.accumulator = 0;
    }
  }
}
