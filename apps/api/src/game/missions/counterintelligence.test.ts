import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { counterintelligenceDto } from './counterintelligence.js';
import { COMPROMISED_VIGILANCE } from './underworld.js';

describe('operational suspicion', () => {
  it('is deterministic, bounded, decays and ignores unfinished missions', () => {
    const registry: MissionRegistry = { missions: [] };
    for (let i = 0; i < 30; i += 1) {
      const mission = startMission(registry, { id: `m${i}`, kind: 'urban-infiltrate', agentId: 'a', now: i * 210, seed: `test-${i}` }, new Set(['a']), 1);
      resolveDueMissions(registry, mission.dueAt);
    }
    const report = counterintelligenceDto(registry, 6300);
    expect(report).toEqual(counterintelligenceDto(structuredClone(registry), 6300));
    expect(report.vigilance).toBeGreaterThanOrEqual(0);
    expect(report.vigilance).toBeLessThanOrEqual(100);
    expect(counterintelligenceDto(registry, 6300 + 40 * 1440).vigilance).toBe(0);
    expect(counterintelligenceDto(registry, 0).agents).toEqual([]);
  });

  it('replays a 36-day exposure series and preserves compromise at the 80 threshold', () => {
    const registry: MissionRegistry = { missions: [] };
    for (let index = 0; index < 38; index += 1) {
      let exposedMission = null;
      for (let attempt = 0; attempt < 1000 && exposedMission === null; attempt += 1) {
        const id = `exposure-${index}-${attempt}`;
        const agentId = `thief-${index}`;
        const candidate = startMission(registry, { id, kind: 'urban-steal', agentId, now: index * 1440, seed: `${id}-seed` }, new Set([agentId]), 3);
        let hash = 2166136261;
        for (const char of `${candidate.seed}:${candidate.id}:exposure`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
        if ((hash >>> 0) / 4294967296 * 100 < 45) exposedMission = candidate;
        else registry.missions.pop();
      }
      if (exposedMission === null) throw new Error('could not find deterministic exposed mission seed');
      exposedMission.parameters = { ...exposedMission.parameters, success: 0 };
      resolveDueMissions(registry, exposedMission.dueAt);
    }
    const at = registry.missions.at(-1)!.dueAt;
    expect(at).toBeGreaterThan(35 * 1440);
    expect(counterintelligenceDto(registry, at).vigilance).toBeGreaterThanOrEqual(COMPROMISED_VIGILANCE);
  });
});