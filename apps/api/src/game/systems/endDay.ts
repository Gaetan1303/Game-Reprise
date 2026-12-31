import { closeDomains } from '../versus/economy.js';
import { syncWorkforce } from '../workforce/clock.js';
import { syncMissions } from '../missions/runtime.js';
import { pendingAtInvasion, resolveSoulOperation } from '../soul/sanctuary.js';
import { CITY_CLOCK_CLOSE_MINUTE, CITY_CLOCK_OPEN_MINUTE } from '../../../../../packages/domain/src/city.js';
import type { GameState } from '../state/types.js';
import { resolveDaily } from './daySystem.js';
import { captureRollback, restoreRollback } from '../state/rollback.js';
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
  // Instantané partagé (héros, donjon, ville, NTR, relations, drapeaux, temps…)
  // + champs propres à la résolution journalière.
  const previous = captureRollback(state);
  const dailyPrevious = {
    knownSpellIds: new Set(state.knownSpellIds),
    preparedSpellIds: new Set(state.preparedSpellIds),
    raidEvents: new Map(state.raidEvents),
    activeRaid: state.activeRaid,
    dayEvent: state.dayEvent,
    missions: structuredClone(state.missions),
  };
  try {
    const op=pendingAtInvasion(state);
    city.minuteOfDay=CITY_CLOCK_CLOSE_MINUTE;
    syncWorkforce(state);
    resolveSoulOperation(state);
    if (op && ritual !== 'interrupt' && ritual !== 'continue') throw new Error('Choisissez de suspendre ou de poursuivre le rituel.');
    if (op && ritual === 'interrupt') {
      op.due += 1440 - CITY_CLOCK_CLOSE_MINUTE + CITY_CLOCK_OPEN_MINUTE;
      state.player.soul.coherence=Math.max(0,state.player.soul.coherence-2);
      op.attending = false;
    } else if (op) op.attending = true;
    // Settle daytime deadlines before the night raid changes agent availability.
    syncMissions(state);
    closeDomains(state);
    if (state.versus?.campaigns.some(c => !c.result && c.encounter && c.manual)) throw new Error('Terminez la campagne avant le raid nocturne.');
    return resolveDaily(state);
  } catch (error) {
    restoreRollback(state, previous);
    state.knownSpellIds = dailyPrevious.knownSpellIds;
    state.preparedSpellIds = dailyPrevious.preparedSpellIds;
    state.raidEvents = dailyPrevious.raidEvents;
    state.activeRaid = dailyPrevious.activeRaid;
    state.dayEvent = dailyPrevious.dayEvent;
    state.missions = dailyPrevious.missions;
    state.restoreCounters(sequence, tick);
    throw error;
  }
}
