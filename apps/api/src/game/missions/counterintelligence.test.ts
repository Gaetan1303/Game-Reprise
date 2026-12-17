import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { counterintelligenceDto } from './counterintelligence.js';

describe('operational suspicion', () => {
  it('is deterministic, bounded, decays and ignores unfinished missions', () => {
    const registry: MissionRegistry = { missions: [] };
    for (let i = 0; i < 30; i++) {
      startMission(registry, { id: `m${i}`, kind: 'urban-infiltrate', agentId: 'a', now: i * 210, seed: 'test' }, new Set(['a']), 1);
      resolveDueMissions(registry, (i + 1) * 210);
    }
    const report = counterintelligenceDto(registry, 6300);
    expect(report).toEqual(counterintelligenceDto(structuredClone(registry), 6300));
    expect(report.vigilance).toBeGreaterThan(0);
    expect(report.vigilance).toBeLessThanOrEqual(100);
    expect(counterintelligenceDto(registry, 6300 + 40 * 1440).vigilance).toBe(0);
    expect(counterintelligenceDto(registry, 0).agents).toEqual([]);
  });
});
