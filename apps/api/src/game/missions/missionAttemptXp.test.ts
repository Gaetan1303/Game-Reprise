import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { agentProgress } from './progression.js';
import { restoreMissionRegistry } from './persistence.js';

describe('mission attempt XP', () => {
  it('preserves attempted and legacy XP but grants none for unavailable teams', () => {
    const registry: MissionRegistry = { missions: [] };
    const mission = startMission(registry, { id: 'm', kind: 'urban-steal', agentId: 'a', agentIds: ['a', 'b'], now: 0, seed: 'test' }, new Set(['a', 'b']), 1);
    resolveDueMissions(registry, mission.dueAt, id => id !== 'b');
    for (const id of ['a', 'b']) {
      expect(agentProgress(restoreMissionRegistry(structuredClone(registry)), id).xp).toBe(0);
    }
    mission.result!.attempted = true;
    expect(agentProgress(registry, 'a').xp).toBe(2);
    delete mission.result!.attempted;
    expect(agentProgress(restoreMissionRegistry(structuredClone(registry)), 'a').xp).toBe(2);
    mission.result!.outcome = 'success';
    mission.result!.attempted = true;
    expect(agentProgress(registry, 'b').xp).toBe(10);
  });
});
