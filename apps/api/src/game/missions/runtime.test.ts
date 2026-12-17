import { describe, expect, it } from 'vitest';
import { startMission, type MissionRegistry } from './engine.js';
import { eligibleMissionAgents, isCharacterOnMission, syncMissions } from './runtime.js';
import { createGameState } from '../state/factory.js';

describe('mission clock integration', () => {
  it('resolves an overnight mission once at its deadline', () => {
    const state = createGameState();
    const registry: MissionRegistry = { missions: [] };
    state.missions = registry;
    const template = [...state.dungeon.characters.values()][0]!;
    state.dungeon.characters.set('a', { ...template, id: 'a', adult: true, essential: false, status: 'resident' });
    state.day = 1;
    state.city.minuteOfDay = 1140;
    startMission(registry, { id: 'm1', agentId: 'a', kind: 'local-recon', now: 1140, seed: 'test' }, new Set(['a']), 1);
    expect(syncMissions(state)).toEqual([]);
    expect(isCharacterOnMission(state, 'a')).toBe(true);
    expect(eligibleMissionAgents(state).has('a')).toBe(false);
    state.day = 2;
    state.city.minuteOfDay = 480;
    expect(syncMissions(state)[0]?.completedAt).toBe(1260);
    expect(isCharacterOnMission(state, 'a')).toBe(false);
    expect(eligibleMissionAgents(state).has('a')).toBe(true);
    expect(syncMissions(state)).toEqual([]);
  });
  it('fails without a discovery if the agent disappears before resolution', () => {
    const state = createGameState();
    const registry: MissionRegistry = { missions: [] };
    state.missions = registry;
    state.day = 1;
    state.city.minuteOfDay = 600;
    const mission = startMission(registry, { id: 'm2', agentId: 'missing', kind: 'local-recon', now: 480, seed: 'test' }, new Set(['missing']), 1);
    mission.parameters = { minutes: 120, success: 100, event: 100 };
    expect(syncMissions(state)[0]).toMatchObject({ outcome: 'failure', eventId: null });
    expect(syncMissions(state)).toEqual([]);
  });
});
