import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, archiveMission, type MissionRegistry } from './engine.js';
import { agentProgress, missionEventSummary } from './progression.js';

describe('mission progression', () => {
  it('derives experience once, including archived reports', () => {
    const registry: MissionRegistry = { missions: [] };
    startMission(registry, { id: 'm1', kind: 'local-recon', agentId: 'a', now: 0, seed: 'test' }, new Set(['a']), 1);
    expect(agentProgress(registry, 'a').xp).toBe(0);
    const [result] = resolveDueMissions(registry, 120);
    const xp = result.outcome === 'success' ? 10 : 2;
    archiveMission(registry, 'm1');
    expect(resolveDueMissions(registry, 240)).toEqual([]);
    expect(agentProgress(registry, 'a').xp).toBe(xp);
    expect(agentProgress(registry, 'b').xp).toBe(0);
    expect(missionEventSummary('local-recon', result)).toBe(result.eventId ? 'Une piste inconnue a été repérée aux alentours.' : null);
  });
});
