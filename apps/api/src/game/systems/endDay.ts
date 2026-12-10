import type { GameState } from '../state/types.js';
import { resolveDaily } from './daySystem.js';
import { gamePhaseOf } from '../lifecycle/gamePhase.js';
import { ensureCityState } from '../city/state.js';

export function resolveEndDay(state: GameState) {
  const phase = gamePhaseOf(state);
  if (phase === 'setup') throw new Error('Choose one trap and one monster before ending the day.');
  if (phase !== 'management') throw new Error('Finish the active raid before ending another day.');
  const city = ensureCityState(state);
  if (city.pendingEvent !== null) {
    throw new Error('Resolve the current city event before ending the day.');
  }

  const sequence = state.idSequence();
  const tick = state.clockTick();
  const previous = {
    dungeon: structuredClone(state.dungeon),
    player: structuredClone(state.player),
    knownSpellIds: new Set(state.knownSpellIds),
    preparedSpellIds: new Set(state.preparedSpellIds),
    raidEvents: new Map(state.raidEvents),
    activeView: state.activeView,
    activeRaid: state.activeRaid,
    dayEvent: state.dayEvent,
    city: structuredClone(city),
  };
  try {
    return resolveDaily(state);
  } catch (error) {
    Object.assign(state, previous);
    state.restoreCounters(sequence, tick);
    throw error;
  }
}
