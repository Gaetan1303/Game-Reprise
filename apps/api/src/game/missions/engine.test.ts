import { describe, expect, it } from 'vitest';
import { archiveMission, missionMinute, resolveDueMissions, startMission, type MissionRegistry } from './engine.js';
const agents = new Set(['a', 'b']);
const input = { id: 'm1', kind: 'local-recon', agentId: 'a', now: 480, seed: 'test' } as const;
describe('local mission kernel', () => {
  it('enforces availability and capacity', () => {
    const registry: MissionRegistry = { missions: [] };
    startMission(registry, input, agents, 2);
    expect(() => startMission(registry, { ...input, id: 'm2' }, agents, 2)).toThrow(/assigned/);
    expect(() => startMission(registry, { ...input, id: 'm2', agentId: 'b' }, agents, 1)).toThrow(/capacity/);
    expect(() => startMission(registry, { ...input, id: 'm2', agentId: 'unknown' }, agents, 2)).toThrow(/unavailable/);
  });
  it('resolves once at the logical deadline, including after reload', () => {
    const registry: MissionRegistry = { missions: [] };
    startMission(registry, input, agents, 1);
    expect(resolveDueMissions(registry, 599)).toEqual([]);
    const restored = structuredClone(registry);
    const results = resolveDueMissions(registry, 600);
    expect(results).toHaveLength(1);
    expect(resolveDueMissions(restored, 900)).toEqual(results);
    expect(resolveDueMissions(registry, 900)).toEqual([]);
    archiveMission(registry, 'm1');
    expect(registry.missions[0]?.result?.archived).toBe(true);
  });
  it('uses the existing day and minute convention across midnight', () => {
    expect(missionMinute(2, 480) - missionMinute(1, 1200)).toBe(720);
  });
});
