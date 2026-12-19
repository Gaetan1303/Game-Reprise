import { describe, expect, it } from 'vitest';
import { startMission, resolveDueMissions, archiveMission, type MissionRegistry } from './engine.js';
import { underworldDto } from './underworld.js';

describe('underworld discovery', () => {
  it('reveals only rumours from delivered successful reports, including archived reports', () => {
    const registry: MissionRegistry = { missions: [] };
    const m = startMission(registry, { id: 'm', kind: 'urban-investigate', agentId: 'a', now: 0, seed: 'test' }, new Set(['a']), 1);
    expect(underworldDto(registry, 210)).toEqual([]);
    resolveDueMissions(registry, 210);
    if (!m.result) throw new Error('Missing result');
    m.result.outcome = 'success';
    expect(underworldDto(registry, 209)).toEqual([]);
    archiveMission(registry, 'm');
    expect(underworldDto(registry, 210)).toMatchObject([{ id: 'local-informants', label: 'Informateurs', discovery: 'rumored', access: 'none', politicalStatus: 'independent', evidenceMissionIds: ['m'] }]);
    m.result.outcome = 'failure';
    expect(underworldDto(registry, 210)).toEqual([]);
  });
});
