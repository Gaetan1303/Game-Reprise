import { describe, expect, it } from 'vitest';
import { tryTrigger, type TriggerContext } from './sceneTrigger.js';
import { World } from './world.js';

function rule(id: string, priority: number, once: boolean, cooldownTicks: number) {
  return {
    id,
    hook: 'room_enter' as const,
    subjectTags: ['raider'],
    roomTags: ['stone'],
    chance: 1,
    cooldownTicks,
    once,
    priority,
    policy: 'continue' as const,
    image: id,
  };
}

function context(tick: number, state: TriggerContext['state']): TriggerContext {
  return {
    hook: 'room_enter',
    subjectId: 'raider-1',
    subjectTags: ['raider'],
    roomId: 'room-1',
    roomTags: ['stone'],
    tick,
    state,
  };
}

describe('tryTrigger', () => {
  it('chooses the highest priority and applies once and cooldown gates', () => {
    const world = new World({ next: () => 'event-1' });
    const state = { once: new Set<string>(), cooldownUntil: new Map<string, number>() };
    const rng = { next: () => 0 };
    const rules = [rule('lower', 1, false, 5), rule('higher', 10, true, 0)];

    expect(tryTrigger(world, context(1, state), rng, rules)?.id).toBe('higher');
    expect(tryTrigger(world, context(2, state), rng, rules)?.id).toBe('lower');
    expect(tryTrigger(world, context(3, state), rng, rules)).toBeNull();
    expect(world.events.map((event) => event.payload)).toHaveLength(2);
  });

  it('returns immediately while blocked and pauses for a soft-pause scene', () => {
    const world = new World({ next: () => 'event-1' });
    const state = { once: new Set<string>(), cooldownUntil: new Map<string, number>() };
    const rng = { next: () => 0 };
    const softPause = { ...rule('pause', 1, false, 0), policy: 'soft_pause' as const };

    world.dispatch({
      type: 'SET_BLOCKED',
      blocked: { policy: 'soft_pause', reason: 'existing', sourceId: 'old' },
    });
    expect(tryTrigger(world, context(1, state), rng, [softPause])).toBeNull();
    expect(world.events).toHaveLength(0);

    world.dispatch({ type: 'CLEAR_BLOCKED' });
    expect(tryTrigger(world, context(1, state), rng, [softPause])?.id).toBe('pause');
    expect(world.blocked?.sourceId).toBe('pause');
  });
});
