import { MISSION_ECONOMY } from './economy.js';
import type { GameState } from '../state/types.js';
import { HOME } from '../../../../../packages/content/src/worldMap.js';
import { LOCAL_MISSIONS, archiveMission, missionMinute, startMission, type MissionKind } from './engine.js';
import { agentProgress, missionEventSummary } from './progression.js';
import { urbanReports } from './intelligence.js';
import { underworldDto } from './underworld.js';
import { counterintelligenceDto } from './counterintelligence.js';
import { eligibleMissionAgents, missionRegistry } from './runtime.js';

// Initial capacity; building upgrades will extend this in a later lot.
const CAPACITY = 2;

export function missionsDto(state: GameState) {
  const missions = state.missions?.missions ?? [];
  return {
    intelligence: urbanReports({ missions }, missionMinute(state.day, state.city.minuteOfDay)),
    underworld: underworldDto({ missions }, missionMinute(state.day, state.city.minuteOfDay)),
    counterintelligence: counterintelligenceDto({ missions }, missionMinute(state.day, state.city.minuteOfDay)),
    capacity: CAPACITY,
    activeCount: missions.filter(m => m.result === null).length,
    agents: [...eligibleMissionAgents(state)].map(id => ({ id, name: state.dungeon.characters.get(id)?.identity.name ?? id })),
    progression: [...new Set(missions.map(m => m.agentId))].map(agentId => ({ agentId, ...agentProgress({ missions }, agentId) })),
    events: missions.flatMap(m => {
      const summary = missionEventSummary(m.kind, m.result);
      return summary === null ? [] : [{ missionId: m.id, summary }];
    }),
    catalogue: Object.entries(LOCAL_MISSIONS).map(([kind, def]) => ({ kind, ...def, ...MISSION_ECONOMY[kind as MissionKind] })),
   missions: missions.map(mission => ({
  id: mission.id,
  kind: mission.kind,
  agentId: mission.agentId,
  startedAt: mission.startedAt,
  dueAt: mission.dueAt,
  result: mission.result ? { ...mission.result } : null, })),
};
}

export function missionCommand(state: GameState, actionId: string, payload: Readonly<Record<string, unknown>>): void {
  if (!state.setupComplete || state.activeRaid !== null || state.surface.position !== HOME) throw new Error('Les missions sont disponibles à Helliyard hors invasion.');
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez les missions avant de confirmer.');
  if (actionId === 'mission-start') {
    const { kind, agentId } = payload;
    if (typeof kind !== 'string' || !Object.hasOwn(LOCAL_MISSIONS, kind) || typeof agentId !== 'string') throw new Error('Mission ou agent invalide.');
    const eligible = eligibleMissionAgents(state);
    if (!eligible.has(agentId)) throw new Error('Agent indisponible.');
    const registry = missionRegistry(state);
    if (registry.missions.filter(m => m.result === null).length >= CAPACITY) throw new Error('Capacité de missions atteinte.');
    const economy = MISSION_ECONOMY[kind as MissionKind];
    if (state.dungeon.gold < BigInt(economy.cost)) throw new Error('Or insuffisant pour cette mission.');
    const now = missionMinute(state.day, state.city.minuteOfDay);
    const id = `mission-${state.nextId()}`;
    const mission = startMission(registry, { id, kind: kind as MissionKind, agentId, now, seed: `${state.dungeon.id}:${now}` }, eligible, CAPACITY);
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
