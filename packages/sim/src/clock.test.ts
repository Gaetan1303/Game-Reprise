import { describe, expect, it } from 'vitest';
import { VirtualClock } from './clock.js';

describe('VirtualClock', () => {
  it('fires same-tick timers in insertion order and suppresses cancelled timers', () => {
    const clock = new VirtualClock();
    const fired: string[] = [];
    clock.schedule(4, () => fired.push('first'));
    const cancelled = clock.schedule(4, () => fired.push('cancelled'));
    clock.schedule(4, () => fired.push('third'));
    clock.cancel(cancelled);

    clock.advance(4);
    expect(fired).toEqual(['first', 'third']);
  });
});
