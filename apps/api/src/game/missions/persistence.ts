import { LOCAL_MISSIONS, type MissionRegistry } from './engine.js';

const LEGACY_PROBABILITIES = {
  'local-recon': { success: 80, event: 25 }, gather: { success: 75, event: 20 },
  ruins: { success: 60, event: 40 }, 'road-watch': { success: 70, event: 25 },
  survivors: { success: 65, event: 35 }, 'deep-recon': { success: 50, event: 45 },
  'urban-observe': { success: 85, event: 15 }, 'urban-investigate': { success: 65, event: 25 },
  'urban-infiltrate': { success: 55, event: 35 }, counterintel: { success: 65, event: 25 },
  'urban-steal': { success: 50, event: 30 }, 'underworld-takeover': { success: 40, event: 0 },
} as const;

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
    const rawIds = m.agentIds ?? [m.agentId];
    if (!Array.isArray(rawIds) || !rawIds.length || rawIds[0] !== m.agentId || !rawIds.every((id): id is string => typeof id === 'string' && !!id) || new Set(rawIds).size !== rawIds.length) throw new Error('Invalid mission group.');
    const agentIds: string[] = rawIds;
    if (typeof m.startedAt !== 'number' || !Number.isSafeInteger(m.startedAt) || m.startedAt < 0 || typeof m.dueAt !== 'number' || !Number.isSafeInteger(m.dueAt) || m.dueAt <= m.startedAt) throw new Error('Invalid mission deadline.');
    // Legacy saves retain their recorded duration and the V0.1 probabilities.
    const legacy = LEGACY_PROBABILITIES[kind];
    const rawParameters = m.parameters === undefined
      ? { minutes: m.dueAt - m.startedAt, ...legacy }
      : m.parameters;
    if (!rawParameters || typeof rawParameters !== 'object') throw new Error('Invalid mission parameters.');
    const { minutes, success, event } = rawParameters as Record<string, unknown>;
    if (typeof minutes !== 'number' || !Number.isSafeInteger(minutes) || minutes <= 0 || minutes !== m.dueAt - m.startedAt ||
        typeof success !== 'number' || !Number.isFinite(success) || success < 0 || success > 100 ||
        typeof event !== 'number' || !Number.isFinite(event) || event < 0 || event > 100) throw new Error('Invalid mission parameters.');
    const parameters = { minutes, success, event };
    ids.add(m.id);
    let result: MissionRegistry['missions'][number]['result'] = null;
    if (m.result === null) {
      if (agentIds.some(id => active.has(id))) throw new Error('Duplicate active agent.');
      agentIds.forEach(id => active.add(id));
    } else {
      if (!m.result || typeof m.result !== 'object') throw new Error('Invalid mission result.');
      const r = m.result as Record<string, unknown>;
      if (r.missionId !== m.id || r.agentId !== m.agentId || r.completedAt !== m.dueAt || (r.outcome !== 'success' && r.outcome !== 'failure') || (r.eventId !== null && r.eventId !== 'local-discovery') || typeof r.archived !== 'boolean') throw new Error('Invalid mission result.');
      if (r.attempted !== undefined && typeof r.attempted !== 'boolean') throw new Error('Invalid mission attempt.');
      if (r.attempted === false && (r.outcome !== 'failure' || r.eventId !== null || r.loot !== undefined)) throw new Error('Invalid unattempted mission result.');
      result = { missionId: m.id, agentId: m.agentId, completedAt: m.dueAt, outcome: r.outcome, eventId: r.eventId, archived: r.archived, ...(typeof r.attempted === 'boolean' ? { attempted: r.attempted } : {}) };
      if (r.loot !== undefined) {
        if (r.outcome !== 'success' || !r.loot || typeof r.loot !== 'object') throw new Error('Invalid mission loot.');
        const { materials, manaPhials } = r.loot as Record<string, unknown>;
        if (typeof materials !== 'number' || !Number.isSafeInteger(materials) || materials < 0 ||
            typeof manaPhials !== 'number' || !Number.isSafeInteger(manaPhials) || manaPhials < 0) throw new Error('Invalid mission loot.');
        result.loot = { materials, manaPhials };
      }
    }
    const goldReward = m.goldReward ?? 0;
    if (typeof goldReward !== 'number' || !Number.isSafeInteger(goldReward) || goldReward < 0) throw new Error('Invalid mission reward.');
    if (m.targetId !== undefined && (typeof m.targetId !== 'string' || !m.targetId)) throw new Error('Invalid mission target.');
    registry.missions.push({ id: m.id, agentId: m.agentId, ...(m.agentIds === undefined ? {} : { agentIds }), kind, seed: m.seed, startedAt: m.startedAt, dueAt: m.dueAt, parameters, ...(m.targetId === undefined ? {} : { targetId: m.targetId as string }), ...(m.goldReward === undefined ? {} : { goldReward }), result });
  }
  return registry;
}
