import { syncMissions } from '../missions/runtime.js';
import { pendingAtInvasion, resolveSoulOperation } from '../soul/sanctuary.js';
import { CITY_CLOCK_CLOSE_MINUTE, CITY_CLOCK_OPEN_MINUTE } from '../../../../../packages/domain/src/city.js';
import type { GameState } from '../state/types.js';
import { resolveDaily } from './daySystem.js';
import { gamePhaseOf } from '../lifecycle/gamePhase.js';
import { ensureCityState } from '../city/state.js';

export function resolveEndDay(state: GameState, ritual?: unknown) {
  const phase = gamePhaseOf(state);
  if (phase === 'setup') throw new Error('Choose one trap and one monster before ending the day.');
  if (phase !== 'management') throw new Error('Finish the active raid before ending another day.');
  const city = ensureCityState(state);
  if (city.pendingEvent !== null) {
    throw new Error('Resolve the current city event before ending the day.');
  }

  if (state.surface.travel !== null || state.surface.position !== 'helliyard') {
    throw new Error('Retournez à Helliyard avant de terminer la journée.');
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
    missions: structuredClone(state.missions),
    npcs: state.npcs === undefined ? undefined : { ...state.npcs },
  };
  try {
    const op=pendingAtInvasion(state);
    city.minuteOfDay=CITY_CLOCK_CLOSE_MINUTE;
    resolveSoulOperation(state);
    if (op && ritual !== 'interrupt' && ritual !== 'continue') throw new Error('Choisissez de suspendre ou de poursuivre le rituel.');
    if (op && ritual === 'interrupt') {
      op.due += 1440 - CITY_CLOCK_CLOSE_MINUTE + CITY_CLOCK_OPEN_MINUTE;
      state.player.soul.coherence=Math.max(0,state.player.soul.coherence-2);
      op.attending = false;
    } else if (op) op.attending = true;
    // Settle daytime deadlines before the night raid changes agent availability.
    syncMissions(state);
    return resolveDaily(state);
  } catch (error) {
    Object.assign(state, previous);
    state.npcs = previous.npcs;
    state.restoreCounters(sequence, tick);
    throw error;
  }
}
