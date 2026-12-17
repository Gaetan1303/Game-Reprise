import type { MissionRegistry, MissionKind } from './engine.js';

const TOPICS: Partial<Record<MissionKind, 'patrols' | 'factions' | 'contacts'>> = {
  'urban-observe': 'patrols',
  'urban-investigate': 'factions',
  'urban-infiltrate': 'contacts',
};

/** A completed round trip delivers a lead, not a verified fact about hidden forces. */
export function urbanReports(registry: MissionRegistry, now: number) {
  return registry.missions.flatMap(mission => {
    const topic = TOPICS[mission.kind];
    const result = mission.result;
    if (!topic || !result || result.outcome !== 'success' || result.completedAt > now) return [];
    const expiresAt = result.completedAt + (topic === 'patrols' ? 360 : 4320);
    return [{ id: `intel-${mission.id}`, missionId: mission.id, sourceId: mission.agentId,
      locationId: 'city', topic, deliveredAt: result.completedAt, expiresAt,
      freshness: now >= expiresAt ? 'expired' : 'fresh',
      estimate: { kind: 'rumor', textKey: `intel.lead.${topic}` },
    }];
  });
}
