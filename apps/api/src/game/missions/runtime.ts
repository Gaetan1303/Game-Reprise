import type { GameState } from '../state/types.js';
import { missionMinute, resolveDueMissions, type MissionRegistry } from './engine.js';

type AvailabilityState = Pick<GameState, 'missions' | 'dungeon' | 'dialogue'>;
type MissionState = Pick<GameState, 'missions'>;

export function missionRegistry(state: Pick<GameState, 'missions'>): MissionRegistry {
  return state.missions ??= { missions: [] };
}

export function isCharacterOnMission(state: MissionState, id: string): boolean {
  return state.missions?.missions.some(m => (m.agentIds ?? [m.agentId]).includes(id) && m.result === null) ?? false;
}

export function isSlaveOnMission(state: Pick<GameState, 'missions' | 'dungeon'>, slaveId: string): boolean {
  const slave = state.dungeon.slaves.get(slaveId);
  return isCharacterOnMission(state, slave?.characterId ?? slaveId);
}

export function assertSlaveNotOnMission(state: Pick<GameState, 'missions' | 'dungeon'>, slaveId: string): void {
  if (isSlaveOnMission(state, slaveId)) throw new Error('Ce personnage est actuellement en mission.');
}

function residentAvailable(state: AvailabilityState, id: string): boolean {
  const character = state.dungeon.characters.get(id);
  const slave = [...state.dungeon.slaves.values()].find(entry => entry.characterId === id);
  const eligibleStatus = character?.status === 'resident' ||
    (character?.status === 'enslaved' && slave !== undefined);
  const unassigned = slave === undefined ||
    (slave.job === 'idle' && slave.roomId === null && slave.raidEquipped !== true);
  return character?.adult === true && eligibleStatus && !character.essential && unassigned &&
    !(state.dialogue?.status === 'ACTIVE' && state.dialogue.targetCharacterId === id);
}

export function syncMissions(state: AvailabilityState & Pick<GameState, 'day' | 'city' | 'services'>) {
  if (!state.missions) return [];
  // Resolve on copies: publish each result only after its reward is credited.
  const registry = state.missions;
  const staged: MissionRegistry = { missions: registry.missions.map(m => ({ ...m })) };
  const completed = resolveDueMissions(staged, missionMinute(state.day, state.city.minuteOfDay), id => residentAvailable(state, id));
  const byId = new Map(registry.missions.map(m => [m.id, m]));
  for (const result of completed) {
    const mission = byId.get(result.missionId);
    if (!mission) throw new Error('Missing mission during settlement.');
    const reward = mission.goldReward ?? 0;
    if (result.outcome === 'success' && reward > 0) {
      state.services.ledger.apply(state.dungeon, BigInt(reward), `mission-reward:${result.missionId}`);
    }
    mission.result = result;
  }
  return completed;
}

/** Only unassigned residents may leave the dungeon. */
export function eligibleMissionAgents(state: AvailabilityState): Set<string> {
  return new Set([...state.dungeon.characters.keys()]
    .filter(id => residentAvailable(state, id) && !isCharacterOnMission(state, id)));
}
