import { counterintelligenceDto } from './counterintelligence.js';
import type { MissionKind, MissionRegistry } from './engine.js';

type Mission = MissionRegistry['missions'][number];

// Provisional local archetypes, not canonical named factions or NPCs.
// Each network is discovered through its own kind of report: no two networks share evidence.
const NETWORKS = [
  { id: 'local-informants', label: 'Informateurs', discoveryKinds: ['urban-investigate'] },
  { id: 'local-thieves', label: 'Voleurs', discoveryKinds: ['urban-infiltrate', 'urban-steal'] },
  { id: 'local-assassins', label: 'Assassins', discoveryKinds: ['counterintel'] },
] as const satisfies readonly { id: string; label: string; discoveryKinds: readonly MissionKind[] }[];
export type NetworkId = (typeof NETWORKS)[number]['id'];
export const NETWORK_IDS: readonly string[] = NETWORKS.map(network => network.id);

/** Successful discovery reports needed before a takeover can be attempted. */
export const TAKEOVER_EVIDENCE = 2;
/** Control is not permanent: it lapses unless the network is taken again. */
export const CONTROL_DURATION_MINUTES = 14 * 1440;
/** While the city is this vigilant, a controlled network is compromised and its benefits are suspended. */
export const COMPROMISED_VIGILANCE = 80;

/** What a controlled network gives: a better chance of success on the missions it supports. */
export const NETWORK_BENEFITS: Readonly<Record<NetworkId, { kinds: readonly MissionKind[]; success: number; text: string }>> = {
  'local-informants': { kinds: ['urban-observe', 'urban-investigate'], success: 10, text: 'Meilleure réussite des observations et enquêtes urbaines.' },
  'local-thieves': { kinds: ['urban-infiltrate', 'urban-steal'], success: 10, text: 'Meilleure réussite des infiltrations et des vols.' },
  'local-assassins': { kinds: ['counterintel'], success: 10, text: 'Meilleure réussite du contre-espionnage.' },
};

const delivered = (m: Mission, now: number) => m.result?.outcome === 'success' && m.result.completedAt <= now;

/** Most recent successful takeover of a network, if its control has not lapsed. */
function activeControlSince(registry: MissionRegistry, id: string, now: number): number | null {
  let latest: number | null = null;
  for (const m of registry.missions) {
    if (m.kind !== 'underworld-takeover' || m.targetId !== id || !delivered(m, now)) continue;
    const at = m.result!.completedAt;
    if (now - at < CONTROL_DURATION_MINUTES && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

export function isControlled(registry: MissionRegistry, id: string, now: number): boolean {
  return activeControlSince(registry, id, now) !== null;
}

export function takeoverInProgress(registry: MissionRegistry, id: string): boolean {
  return registry.missions.some(m => m.kind === 'underworld-takeover' && m.targetId === id && m.result === null);
}

export function evidenceOf(registry: MissionRegistry, id: string, now: number): string[] {
  const network = NETWORKS.find(entry => entry.id === id);
  if (!network) return [];
  const kinds: readonly MissionKind[] = network.discoveryKinds;
  return registry.missions.filter(m => kinds.includes(m.kind) && delivered(m, now)).map(m => m.id).sort();
}

export function isCompromised(registry: MissionRegistry, now: number): boolean {
  return counterintelligenceDto(registry, now).vigilance >= COMPROMISED_VIGILANCE;
}

/** Success bonus granted by the controlled, uncompromised networks for a mission kind. */
export function controlledNetworkBonus(registry: MissionRegistry, kind: MissionKind, now: number): number {
  if (isCompromised(registry, now)) return 0;
  return NETWORKS.reduce((sum, network) => {
    const benefit = NETWORK_BENEFITS[network.id];
    return sum + (benefit.kinds.includes(kind) && isControlled(registry, network.id, now) ? benefit.success : 0);
  }, 0);
}

/** Historical reports unlock rumours only; control comes from a successful takeover, and it can lapse. */
export function underworldDto(registry: MissionRegistry, now: number) {
  const compromised = isCompromised(registry, now);
  return NETWORKS.flatMap(network => {
    const evidence = evidenceOf(registry, network.id, now);
    const since = activeControlSince(registry, network.id, now);
    const controlled = since !== null;
    if (evidence.length === 0 && !controlled) return [];
    const inProgress = takeoverInProgress(registry, network.id);
    return [{ id: network.id, label: network.label,
      discovery: controlled ? 'controlled' as const : 'rumored' as const,
      access: controlled ? 'full' as const : 'none' as const,
      politicalStatus: controlled ? 'controlled' as const : 'independent' as const,
      evidenceMissionIds: evidence,
      controlledUntil: since === null ? null : since + CONTROL_DURATION_MINUTES,
      compromised: controlled && compromised,
      takeover: { requiredEvidence: TAKEOVER_EVIDENCE, available: !controlled && evidence.length >= TAKEOVER_EVIDENCE && !inProgress, inProgress },
      benefit: NETWORK_BENEFITS[network.id].text }];
  });
}
