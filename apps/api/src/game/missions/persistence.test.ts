import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { restoreMissionRegistry } from './persistence.js';

describe('mission persistence', () => {
  it('migrates old saves without missions', () => {
    expect(restoreMissionRegistry(undefined)).toEqual({ missions: [] });
  });
  it('preserves completed results without resolving twice', () => {
    const registry: MissionRegistry = { missions: [] };
    startMission(registry, { id: 'm1', agentId: 'a', kind: 'local-recon', now: 480, seed: 'test' }, new Set(['a']), 1);
    resolveDueMissions(registry, 600);
    const restored = restoreMissionRegistry(JSON.parse(JSON.stringify(registry)));
    expect(restored).toEqual(registry);
    expect(resolveDueMissions(restored, 900)).toEqual([]);
  });
  it('rejects malformed deadlines', () => {
    expect(() => restoreMissionRegistry({ missions: [{ id: 'm1', agentId: 'a', kind: 'local-recon', now: 480, seed: 'test', dueAt: 0 }] })).toThrow(/deadline/);
  });
});
