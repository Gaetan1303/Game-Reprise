import { MISSION_BASE_CAPACITY, MISSION_ECONOMY, missionLoot } from './economy.js';
import type { GameState } from '../state/types.js';
import { HOME } from '../../../../../packages/content/src/worldMap.js';
import { LOCAL_MISSIONS, TEAM_SUCCESS_BONUS, archiveMission, effectiveMissionSuccess, missionMinute, startMission, type MissionKind } from './engine.js';
import { agentProgress, missionEventSummary } from './progression.js';
import { urbanReports } from './intelligence.js';
import { NETWORK_IDS, controlledNetworkBonus, underworldDto } from './underworld.js';
import { heritageMissionSuccessBonus } from '../soul/heritages.js';
import { counterintelligenceDto } from './counterintelligence.js';
import { eligibleMissionAgents, missionRegistry } from './runtime.js';

const CAPACITY = MISSION_BASE_CAPACITY;

export function missionsDto(state: GameState) {
  const missions = state.missions?.missions ?? [];
  const now = missionMinute(state.day, state.city.minuteOfDay);
  const nameOf = (id: string) => state.dungeon.characters.get(id)?.identity.name ?? 'Personnage indisponible';
  const counterintelligence = counterintelligenceDto({ missions }, now);
  return {
    intelligence: urbanReports({ missions }, missionMinute(state.day, state.city.minuteOfDay)),
    underworld: underworldDto({ missions }, missionMinute(state.day, state.city.minuteOfDay)),
    counterintelligence: { ...counterintelligence, agents: counterintelligence.agents.map(entry => ({ ...entry, name: nameOf(entry.agentId) })) },
    teamBonus: TEAM_SUCCESS_BONUS,
    capacity: CAPACITY,
    activeCount: missions.filter(m => m.result === null).length,
    agents: [...eligibleMissionAgents(state)].map(id => ({ id, name: nameOf(id) })),
    progression: [...new Set(missions.flatMap(m => m.agentIds ?? [m.agentId]))].map(agentId => ({ agentId, ...agentProgress({ missions }, agentId) })),
    events: missions.flatMap(m => {
      const summary = missionEventSummary(m.kind, m.result);
      return summary === null ? [] : [{ missionId: m.id, summary }];
    }),
    catalogue: Object.entries(LOCAL_MISSIONS).map(([kind, def]) => {
      const networkBonus = controlledNetworkBonus({ missions }, kind as MissionKind, now);
      return { kind, ...def, baseSuccess: def.success, networkBonus, success: effectiveMissionSuccess(kind as MissionKind, networkBonus + heritageMissionSuccessBonus(state, kind as MissionKind)), ...MISSION_ECONOMY[kind as MissionKind], loot: missionLoot(kind as MissionKind, true) };
    }),
   missions: missions.map(mission => ({
  id: mission.id,
  kind: mission.kind,
  agentId: mission.agentId,
  agentIds: mission.agentIds ?? [mission.agentId],
  agentNames: (mission.agentIds ?? [mission.agentId]).map(nameOf),
  goldReward: mission.goldReward ?? 0,
  startedAt: mission.startedAt,
  dueAt: mission.dueAt,
  targetId: mission.targetId ?? null,
  successChance: mission.parameters.success,
  result: mission.result ? { ...mission.result } : null, })),
};
}

export function missionCommand(state: GameState, actionId: string, payload: Readonly<Record<string, unknown>>): void {
  if (!state.setupComplete || state.activeRaid !== null || state.surface.position !== HOME) throw new Error('Les missions sont disponibles à Helliyard hors invasion.');
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez les missions avant de confirmer.');
  if (actionId === 'mission-start') {
    const { kind, targetId } = payload;
    const raw = payload.agentIds ?? [payload.agentId];
    if (typeof kind !== 'string' || !Object.hasOwn(LOCAL_MISSIONS, kind) || !Array.isArray(raw) || !raw.length || !raw.every((id): id is string => typeof id === 'string')) throw new Error('Mission ou agent invalide.');
    const agentIds: string[] = raw;
    const agentId = agentIds[0]!;
    const eligible = eligibleMissionAgents(state);
    if (new Set(agentIds).size !== agentIds.length || agentIds.some(id => !eligible.has(id))) throw new Error('Agent indisponible.');
    const registry = missionRegistry(state);
    if (registry.missions.filter(m => m.result === null).length >= CAPACITY) throw new Error('Capacité de missions atteinte.');
    const economy = MISSION_ECONOMY[kind as MissionKind];
    if (state.dungeon.gold < BigInt(economy.cost)) throw new Error('Or insuffisant pour cette mission.');
    const now = missionMinute(state.day, state.city.minuteOfDay);
    if (kind === 'underworld-takeover') {
      if (typeof targetId !== 'string' || !NETWORK_IDS.includes(targetId)) throw new Error('Réseau cible invalide.');
      if (!underworldDto(registry, now).find(entry => entry.id === targetId)?.takeover.available) throw new Error('Ce réseau ne peut pas être pris pour le moment.');
    } else if (targetId !== undefined) {
      throw new Error('Cette mission n’a pas de cible.');
    }
    const id = `mission-${state.nextId()}`;
    const mission = startMission(registry, { id, kind: kind as MissionKind, agentId, agentIds, now, seed: `${state.dungeon.id}:${now}`, ...(typeof targetId === 'string' ? { targetId } : {}), successBonus: controlledNetworkBonus(registry, kind as MissionKind, now) + heritageMissionSuccessBonus(state, kind as MissionKind) }, eligible, CAPACITY);
    mission.goldReward = economy.reward;
    if (economy.cost > 0) state.services.ledger.apply(state.dungeon, -BigInt(economy.cost), `mission-cost:${id}`);
  } else if (actionId === 'mission-archive') {
    if (typeof payload.missionId !== 'string') throw new Error('Identifiant de mission requis.');
    archiveMission(missionRegistry(state), payload.missionId);
  } else {
    throw new Error('Commande de mission inconnue.');
  }
  state.dungeon.version += 1;
}
