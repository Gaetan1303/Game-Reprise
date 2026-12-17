import type { GameState } from '../state/types.js';
import { missionMinute, resolveDueMissions, type MissionRegistry } from './engine.js';

export function missionRegistry(state: Pick<GameState, 'missions'>): MissionRegistry {
  return state.missions ??= { missions: [] };
}

export function syncMissions(state: Pick<GameState, 'missions' | 'day' | 'city'>) {
  if (!state.missions) return [];
  return resolveDueMissions(state.missions, missionMinute(state.day, state.city.minuteOfDay));
}

/** First slice: free dungeon residents only; legacy room/raid assignments stay excluded. */
export function eligibleMissionAgents(state: Pick<GameState, 'missions' | 'dungeon'>): Set<string> {
  const busy = new Set(state.missions?.missions.filter(m => m.result === null).map(m => m.agentId) ?? []);
  for (const slave of state.dungeon.slaves.values()) {
    if (slave.characterId) busy.add(slave.characterId);
  }
  return new Set([...state.dungeon.characters.values()]
    .filter(character => character.adult && character.status === 'resident' && !busy.has(character.id))
    .map(character => character.id));
}
