import { describe, expect, it } from 'vitest';
import {
  GAME_PHASE_TRANSITIONS,
  GameLoop,
  canTransitionGamePhase,
  type GameLoopHooks,
} from './gameLoop.js';
import { World } from './world.js';

interface SetupOptions {
  setupComplete?: boolean;
  raidFinished?: boolean;
}

function setup(options: SetupOptions = {}) {
  const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
  const calls = { economy: 0, raid: 0 };
  const hooks: GameLoopHooks = {
    isSetupComplete: () => options.setupComplete ?? true,
    resolveEconomy: () => {
      calls.economy += 1;
      return { income: 120n, upkeep: 45n };
    },
    startNightRaid: () => {
      calls.raid += 1;
    },
    isRaidFinished: () => options.raidFinished ?? true,
  };
  const loop = new GameLoop(world, hooks);
  return { world, loop, calls };
}

describe('GameLoop', () => {
  it('starts in setup and refuses to open the day while the setup is incomplete', () => {
    const { loop, world } = setup({ setupComplete: false });

    expect(loop.phase).toBe('setup');
    expect(loop.day).toBe(0);
    expect(() => loop.completeSetup()).toThrow('before the setup is complete');
    expect(loop.phase).toBe('setup');
    expect(world.events).toHaveLength(0);
  });

  it('applies the economy once and starts the raid when the day ends', () => {
    const { loop, world, calls } = setup();

    loop.completeSetup();
    expect(loop.phase).toBe('day');
    expect(loop.day).toBe(1);
    expect(loop.allowsDungeonManagement).toBe(true);

    loop.endDay();

    expect(loop.phase).toBe('night');
    expect(loop.isNightRaidActive).toBe(true);
    expect(loop.allowsDungeonManagement).toBe(false);
    expect(loop.canEndDay()).toBe(false);
    expect(calls.economy).toBe(1);
    expect(calls.raid).toBe(1);
    expect(loop.economy).toEqual({ income: 120n, upkeep: 45n });

    const ended = world.events.find((event) => event.type === 'DAY_ENDED');
    expect(ended?.payload).toMatchObject({ day: 1, income: 120n, upkeep: 45n, net: 75n });
    expect(world.events.some((event) => event.type === 'NIGHT_RAID_STARTED')).toBe(true);
  });

  it('rejects a second end day while the raid is running and resolves the economy once', () => {
    const { loop, calls } = setup();

    loop.completeSetup();
    loop.endDay();

    expect(() => loop.endDay()).toThrow('Invalid game phase transition night -> day-resolution');
    expect(calls.economy).toBe(1);
    expect(calls.raid).toBe(1);
  });

  it('only opens the report once the raid is finished', () => {
    const { loop } = setup({ raidFinished: false });

    loop.completeSetup();
    loop.endDay();

    expect(() => loop.finishRaid()).toThrow('still in progress');
    expect(loop.phase).toBe('night');
  });

  it('returns to the management loop with the next day after the report', () => {
    const { loop, world } = setup();

    loop.completeSetup();
    loop.endDay();
    loop.finishRaid();
    expect(loop.phase).toBe('report');
    expect(loop.allowsDungeonManagement).toBe(true);
    expect(() => loop.endDay()).toThrow('Invalid game phase transition report -> day-resolution');

    loop.returnToDungeon();

    expect(loop.phase).toBe('day');
    expect(loop.day).toBe(2);
    expect(world.events.filter((event) => event.type === 'DAY_STARTED')).toHaveLength(2);
  });

  it('resolves the economy exactly once per day across several cycles', () => {
    const { loop, calls } = setup();

    loop.completeSetup();
    loop.endDay();
    loop.finishRaid();
    loop.returnToDungeon();
    loop.endDay();

    expect(calls.economy).toBe(2);
    expect(calls.raid).toBe(2);
    expect(loop.day).toBe(2);
  });

  it('exposes the phase transition table and refuses off-table transitions', () => {
    expect(canTransitionGamePhase('day', 'day-resolution')).toBe(true);
    expect(canTransitionGamePhase('day', 'night')).toBe(false);
    expect(canTransitionGamePhase('report', 'night')).toBe(false);
    expect(GAME_PHASE_TRANSITIONS.report).toEqual(['day']);

    const { loop } = setup();
    expect(() => loop.returnToDungeon()).toThrow('only available after the raid report');
  });

  it('emits a phase changed event for every transition', () => {
    const { world, loop } = setup();

    loop.completeSetup();
    loop.endDay();
    loop.finishRaid();
    loop.returnToDungeon();

    const phases = world.events
      .filter((event) => event.type === 'PHASE_CHANGED')
      .map((event) => (event.payload as { to: string }).to);
    expect(phases).toEqual(['day', 'day-resolution', 'night', 'report', 'day']);
  });
});
