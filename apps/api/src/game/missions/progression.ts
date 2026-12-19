import type { MissionRegistry, MissionKind, MissionResult } from './engine.js';

const THRESHOLDS = [0, 50, 150, 300, 600, 1000];

/** Completed reports are the source of truth, including archived reports. */
export function agentProgress(registry: MissionRegistry, agentId: string) {
  const completed = registry.missions.filter(m => (m.agentIds ?? [m.agentId]).includes(agentId) && m.result !== null);
  const xp = completed.reduce((sum, m) => sum + (m.result?.attempted === false ? 0 : m.result?.outcome === 'success' ? 10 : 2), 0);
  const rank = THRESHOLDS.filter(threshold => xp >= threshold).length - 1;
  return { xp, rank, completed: completed.length, nextRankXp: THRESHOLDS[rank + 1] ?? null };
}

const DISCOVERIES: Record<MissionKind, string> = {
  'local-recon': 'Une piste inconnue a été repérée aux alentours.',
  gather: 'Un site de collecte potentiel a été repéré.',
  ruins: 'Des vestiges inconnus ont été signalés.',
  'road-watch': 'Des mouvements inhabituels ont été observés.',
  survivors: 'Des traces de passage ont été découvertes.',
  'deep-recon': 'Une piste vers une zone inexplorée a été signalée.',
  'urban-observe': 'Une piste concernant les patrouilles a été signalée.',
  'urban-investigate': 'Une piste concernant les factions a été signalée.',
  'urban-infiltrate': 'Une piste concernant les contacts urbains a été signalée.',
  counterintel: 'Une anomalie dans les rapports a été signalée.',
  'urban-steal': 'Une occasion de vol a été repérée en ville.',
  'underworld-takeover': 'Un contact des bas-fonds propose un nouvel arrangement.',
};

/** Informational events only: no inventory or world mutation. */
export function missionEventSummary(kind: MissionKind, result: MissionResult | null): string | null {
  return result?.eventId === 'local-discovery' ? DISCOVERIES[kind] : null;
}
