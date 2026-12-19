import type { MissionKind, MissionRegistry } from './engine.js';

// Provisional local archetypes, not canonical named factions or NPCs.
const NETWORKS = [
  { id: 'local-informants', label: 'Informateurs', discoveryMission: 'urban-investigate' },
  { id: 'local-thieves', label: 'Voleurs', discoveryMission: 'urban-infiltrate' },
  { id: 'local-assassins', label: 'Assassins', discoveryMission: 'urban-infiltrate' },
] as const;
export type NetworkId = (typeof NETWORKS)[number]['id'];
export const NETWORK_IDS: readonly string[] = NETWORKS.map(network => network.id);

/** Successful discovery reports needed before a takeover can be attempted. */
export const TAKEOVER_EVIDENCE = 2;

/** What a controlled network gives: a better chance of success on the missions it supports. */
export const NETWORK_BENEFITS: Readonly<Record<NetworkId, { kinds: readonly MissionKind[]; success: number; text: string }>> = {
  'local-informants': { kinds: ['urban-observe', 'urban-investigate'], success: 10, text: 'Meilleure réussite des observations et enquêtes urbaines.' },
  'local-thieves': { kinds: ['urban-infiltrate', 'urban-steal'], success: 10, text: 'Meilleure réussite des infiltrations et des vols.' },
  'local-assassins': { kinds: ['counterintel'], success: 10, text: 'Meilleure réussite du contre-espionnage.' },
};

const delivered = (m: MissionRegistry['missions'][number], now: number) => m.result?.outcome === 'success' && m.result.completedAt <= now;

/** A takeover is a real mission: control exists only once one of them succeeded. */
export function isControlled(registry: MissionRegistry, id: string, now: number): boolean {
  return registry.missions.some(m => m.kind === 'underworld-takeover' && m.targetId === id && delivered(m, now));
}

export function takeoverInProgress(registry: MissionRegistry, id: string): boolean {
  return registry.missions.some(m => m.kind === 'underworld-takeover' && m.targetId === id && m.result === null);
}

export function evidenceOf(registry: MissionRegistry, id: string, now: number): string[] {
  const network = NETWORKS.find(entry => entry.id === id);
  if (!network) return [];
  return registry.missions.filter(m => m.kind === network.discoveryMission && delivered(m, now)).map(m => m.id).sort();
}

/** Success bonus granted by the controlled networks for a mission kind. */
export function controlledNetworkBonus(registry: MissionRegistry, kind: MissionKind, now: number): number {
  return NETWORKS.reduce((sum, network) => {
    const benefit = NETWORK_BENEFITS[network.id];
    return sum + (benefit.kinds.includes(kind) && isControlled(registry, network.id, now) ? benefit.success : 0);
  }, 0);
}

/** Historical reports unlock rumours only; membership and ownership come from a successful takeover mission. */
export function underworldDto(registry: MissionRegistry, now: number) {
  return NETWORKS.flatMap(network => {
    const evidence = evidenceOf(registry, network.id, now);
    const controlled = isControlled(registry, network.id, now);
    if (evidence.length === 0 && !controlled) return [];
    return [{ id: network.id, label: network.label,
      discovery: controlled ? 'controlled' as const : 'rumored' as const,
      access: controlled ? 'full' as const : 'none' as const,
      politicalStatus: controlled ? 'controlled' as const : 'independent' as const,
      evidenceMissionIds: evidence,
      takeover: { requiredEvidence: TAKEOVER_EVIDENCE, available: !controlled && evidence.length >= TAKEOVER_EVIDENCE && !takeoverInProgress(registry, network.id), inProgress: takeoverInProgress(registry, network.id) },
      benefit: NETWORK_BENEFITS[network.id].text }];
  });
}
