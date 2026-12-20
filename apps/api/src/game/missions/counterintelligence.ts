import type { MissionRegistry } from './engine.js';

const EXPOSURE = { 'urban-observe': 15, 'urban-investigate': 25, 'urban-infiltrate': 40, 'urban-steal': 45, 'underworld-takeover': 35 } as const;

/** Provisional operational suspicion, reconstructed from the full completed mission history. */
export function counterintelligenceDto(registry: MissionRegistry, now: number) {
  const agents = new Map<string, number>();
  let vigilance = 0;
  const firstDay = registry.missions.reduce(
    (earliest, mission) => mission.result !== null && mission.dueAt <= now
      ? Math.min(earliest, Math.floor(mission.dueAt / 1440)) : earliest,
    Math.floor(now / 1440),
  );
  const from = Math.max(0, firstDay * 1440);
  let day = Math.floor(from / 1440);
  const decay = (nextDay: number) => {
    const elapsed = nextDay - day;
    for (const [id, value] of agents) agents.set(id, Math.max(0, value - elapsed * 5));
    vigilance = Math.max(0, vigilance - elapsed * 3);
    day = nextDay;
  };
  const completed = registry.missions.filter(m => m.result !== null && m.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const mission of completed) {
    decay(Math.floor(mission.dueAt / 1440));
    if (mission.result?.attempted === false) continue;
    if (mission.kind === 'counterintel') {
      if (mission.result?.outcome === 'success') {
        agents.set(mission.agentId, Math.max(0, (agents.get(mission.agentId) ?? 0) - 15));
        vigilance = Math.max(0, vigilance - 5);
      }
      continue;
    }
    if (!Object.hasOwn(EXPOSURE, mission.kind)) continue;
    let hash = 2166136261;
    for (const char of `${mission.seed}:${mission.id}:exposure`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    if ((hash >>> 0) / 4294967296 * 100 >= EXPOSURE[mission.kind as keyof typeof EXPOSURE]) continue;
    agents.set(mission.agentId, Math.min(100, (agents.get(mission.agentId) ?? 0) + 20));
    vigilance = Math.min(100, vigilance + 10);
  }
  decay(Math.floor(now / 1440));
  return { territoryId: 'city', vigilance, agents: [...agents].map(([agentId, suspicion]) => ({ agentId, suspicion })) };
}
