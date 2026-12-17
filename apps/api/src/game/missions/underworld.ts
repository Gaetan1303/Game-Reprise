import type { MissionRegistry } from './engine.js';

// Provisional local archetypes, not canonical named factions or NPCs.
const NETWORKS = [
  { id: 'local-informants', label: 'Informateurs', discoveryMission: 'urban-investigate' },
  { id: 'local-thieves', label: 'Voleurs', discoveryMission: 'urban-infiltrate' },
  { id: 'local-assassins', label: 'Assassins', discoveryMission: 'urban-infiltrate' },
] as const;

/** Historical reports unlock rumours only, never membership or ownership. */
export function underworldDto(registry: MissionRegistry, now: number) {
  return NETWORKS.flatMap(network => {
    const evidence = registry.missions.filter(m => m.kind === network.discoveryMission && m.result?.outcome === 'success' && m.result.completedAt <= now);
    if (evidence.length === 0) return [];
    return [{ id: network.id, label: network.label, discovery: 'rumored' as const,
      access: 'none' as const, politicalStatus: 'independent' as const,
      evidenceMissionIds: evidence.map(m => m.id).sort() }];
  });
}
