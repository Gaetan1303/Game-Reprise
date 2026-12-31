import type { GameState } from '../state/types.js';
import { generate } from './generation.js';
import { dispatch, treaty, scout } from './diplomacy.js';
import { consumeDayMinutes } from '../city/state.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';

export function versusCommand(state: GameState, action: string, payload: Readonly<Record<string, unknown>>) {
  if (state.surface.position !== 'helliyard' || state.activeRaid || state.city.pendingEvent || state.surface.travel ||
      state.dialogue?.status === 'ACTIVE' || state.narrativeStepId || state.onboardingStage !== 'day-one') {
    throw new Error('Gestion régionale indisponible.');
  }
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez la carte.');
  if (action === 'versus-start') {
    generate(state, Number(payload.seed), Number(payload.count));
    return;
  }
  const world = state.versus;
  if (!world) throw new Error('Monde régional inactif.');
  const home = state.dungeon.id;
  const target = String(payload.target);
  if (action === 'versus-wait') {
    const minutes = Math.min(60, CITY_CLOCK_CLOSE_MINUTE - state.city.minuteOfDay);
    if (!minutes) throw new Error('La journée est terminée.');
    consumeDayMinutes(state, minutes);
  } else if (action === 'versus-scout') {
    const domain = [...world.domains.values()].find(d => d.site === target);
    if (!domain) throw new Error('Aucun signal détecté.');
    scout(state, domain.dungeon.id, String(payload.agentId));
  } else if (action === 'versus-treaty') {
    treaty(state, home, target, String(payload.kind));
  } else if (action === 'versus-send') {
    dispatch(state, home, target, String(payload.itemId), Number(payload.quantity));
  } else throw new Error('Commande régionale inconnue.');
}
