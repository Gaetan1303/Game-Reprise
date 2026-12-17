import { LOCAL_MISSIONS, type MissionRegistry } from './engine.js';

/** Validate before installing a saved registry; old saves start empty. */
export function restoreMissionRegistry(value: unknown): MissionRegistry {
  if (value === undefined) return { missions: [] };
  if (!value || typeof value !== 'object' || !('missions' in value) || !Array.isArray(value.missions)) throw new Error('Invalid mission registry.');
  const ids = new Set<string>();
  const active = new Set<string>();
  const registry: MissionRegistry = { missions: [] };
  for (const raw of value.missions as unknown[]) {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid mission.');
    const m = raw as Record<string, unknown>;
    if (typeof m.id !== 'string' || !m.id || ids.has(m.id) || typeof m.agentId !== 'string' || !m.agentId || typeof m.seed !== 'string' || !m.seed || typeof m.kind !== 'string' || !Object.hasOwn(LOCAL_MISSIONS, m.kind)) throw new Error('Invalid mission identity.');
    const kind = m.kind as keyof typeof LOCAL_MISSIONS;
    if (typeof m.startedAt !== 'number' || !Number.isSafeInteger(m.startedAt) || m.startedAt < 0 || typeof m.dueAt !== 'number' || !Number.isSafeInteger(m.dueAt) || m.dueAt !== m.startedAt + LOCAL_MISSIONS[kind].minutes) throw new Error('Invalid mission deadline.');
    ids.add(m.id);
    let result: MissionRegistry['missions'][number]['result'] = null;
    if (m.result === null) {
      if (active.has(m.agentId)) throw new Error('Duplicate active agent.');
      active.add(m.agentId);
    } else {
      if (!m.result || typeof m.result !== 'object') throw new Error('Invalid mission result.');
      const r = m.result as Record<string, unknown>;
      if (r.missionId !== m.id || r.agentId !== m.agentId || r.completedAt !== m.dueAt || (r.outcome !== 'success' && r.outcome !== 'failure') || (r.eventId !== null && r.eventId !== 'local-discovery') || typeof r.archived !== 'boolean') throw new Error('Invalid mission result.');
      result = { missionId: m.id, agentId: m.agentId, completedAt: m.dueAt, outcome: r.outcome, eventId: r.eventId, archived: r.archived };
    }
    registry.missions.push({ id: m.id, agentId: m.agentId, kind, seed: m.seed, startedAt: m.startedAt, dueAt: m.dueAt, result });
  }
  return registry;
}
