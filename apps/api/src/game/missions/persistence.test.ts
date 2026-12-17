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
  it('preserves legacy durations independently of the current catalogue', () => {
    const restored = restoreMissionRegistry({ missions: [{ id: 'm1', agentId: 'a', kind: 'local-recon', startedAt: 480, dueAt: 570, seed: 'test', result: null }] });
    expect(restored.missions[0]?.parameters).toEqual({ minutes: 90, success: 80, event: 25 });
    expect(resolveDueMissions(restored, 569)).toEqual([]);
    expect(resolveDueMissions(restored, 570)).toHaveLength(1);
  });
  it('uses persisted probabilities instead of catalogue probabilities', () => {
    const restored = restoreMissionRegistry({ missions: [{ id: 'm1', agentId: 'a', kind: 'local-recon', startedAt: 480, dueAt: 570, seed: 'test', result: null, parameters: { minutes: 90, success: 0, event: 100 } }] });
    expect(resolveDueMissions(restored, 570)[0]).toMatchObject({ outcome: 'failure', eventId: 'local-discovery' });
  });
  it('rejects malformed deadlines', () => {
    expect(() => restoreMissionRegistry({ missions: [{ id: 'm1', agentId: 'a', kind: 'local-recon', now: 480, seed: 'test', dueAt: 0 }] })).toThrow(/deadline/);
  });
});
