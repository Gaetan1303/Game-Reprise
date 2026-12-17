import type { GameState } from '../state/types.js';
import { missionMinute, resolveDueMissions, type MissionRegistry } from './engine.js';

type AvailabilityState = Pick<GameState, 'missions' | 'dungeon' | 'dialogue'>;

export function missionRegistry(state: Pick<GameState, 'missions'>): MissionRegistry {
  return state.missions ??= { missions: [] };
}

export function isCharacterOnMission(state: Pick<GameState, 'missions'>, id: string): boolean {
  return state.missions?.missions.some(m => m.agentId === id && m.result === null) ?? false;
}

function residentAvailable(state: AvailabilityState, id: string): boolean {
  const character = state.dungeon.characters.get(id);
  return character?.adult === true && character.status === 'resident' && !character.essential &&
    ![...state.dungeon.slaves.values()].some(slave => slave.characterId === id) &&
    !(state.dialogue?.status === 'ACTIVE' && state.dialogue.targetCharacterId === id);
}

export function syncMissions(state: AvailabilityState & Pick<GameState, 'day' | 'city' | 'services'>) {
  if (!state.missions) return [];
  const completed = resolveDueMissions(state.missions, missionMinute(state.day, state.city.minuteOfDay), id => residentAvailable(state, id));
  for (const result of completed) {
    const mission = state.missions.missions.find(m => m.id === result.missionId);
    const reward = mission?.goldReward ?? 0;
    if (result.outcome === 'success' && reward > 0) {
      state.services.ledger.apply(state.dungeon, BigInt(reward), `mission-reward:${result.missionId}`);
    }
  }
  return completed;
}

/** Only unassigned residents may leave the dungeon. */
export function eligibleMissionAgents(state: AvailabilityState): Set<string> {
  return new Set([...state.dungeon.characters.keys()]
    .filter(id => residentAvailable(state, id) && !isCharacterOnMission(state, id)));
}
