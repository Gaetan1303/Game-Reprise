import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { urbanReports } from './intelligence.js';

describe('urban intelligence', () => {
  it('only delivers successful urban reports after the return trip', () => {
    const registry: MissionRegistry = { missions: [] };
    const mission = startMission(registry, { id: 'm', kind: 'urban-observe', agentId: 'a', now: 480, seed: 'test' }, new Set(['a']), 1);
    expect(mission.dueAt).toBe(600);
    expect(urbanReports(registry, 599)).toEqual([]);
    resolveDueMissions(registry, 600);
    if (!mission.result) throw new Error('Missing result');
    mission.result.outcome = 'success';
    expect(urbanReports(registry, 600)[0]?.topic).toBe('patrols');
    expect(urbanReports(registry, 960)[0]?.freshness).toBe('expired');
    mission.result.outcome = 'failure';
    expect(urbanReports(registry, 960)).toEqual([]);
  });
});
