import { describe, expect, it } from 'vitest';
import { startMission, type MissionRegistry } from './engine.js';
import { syncMissions } from './runtime.js';
import { createGameState } from '../state/factory.js';

describe('mission clock integration', () => {
  it('resolves an overnight mission once at its deadline', () => {
    const state = createGameState();
    const registry: MissionRegistry = { missions: [] };
    state.missions = registry;
    state.day = 1;
    state.city.minuteOfDay = 1140;
    startMission(registry, { id: 'm1', agentId: 'a', kind: 'local-recon', now: 1140, seed: 'test' }, new Set(['a']), 1);
    expect(syncMissions(state)).toEqual([]);
    state.day = 2;
    state.city.minuteOfDay = 480;
    expect(syncMissions(state)[0]?.completedAt).toBe(1260);
    expect(syncMissions(state)).toEqual([]);
  });
});
