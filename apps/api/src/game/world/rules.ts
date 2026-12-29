import type { GameState } from '../state/types.js';
import { HOME, CITY, STONE, WORLD_PLACES, WORLD_ROUTES, SURFACE_BALANCE } from '../../../../../packages/content/src/worldMap.js';
import { CITY_CLOCK_CLOSE_MINUTE, cityBlocked } from '../../../../../packages/domain/src/city.js';
import type { WorldProgress } from '../../../../../packages/domain/src/worldProgress.js';

export function placeUnlocked(world: WorldProgress, id: string): boolean {
  const place = WORLD_PLACES.find((item) => item.id === id);
  return place !== undefined && !place.locked && (!place.requiresInvestigation ||
    world.investigation.stage === 'confirmed' || world.investigation.stage === 'resolved');
}

export function routeBetween(from: string, to: string) {
  return WORLD_ROUTES.find((route) =>
    (route.from === from && route.to === to) || (route.from === to && route.to === from));
}

export function returnMinutes(world: WorldProgress, from = world.position): number {
  const unsettled = new Map(WORLD_PLACES.filter((place) => placeUnlocked(world, place.id))
    .map((place) => [place.id, place.id === HOME ? 0 : Infinity]));
  while (unsettled.size) {
    const [id, distance] = [...unsettled.entries()].reduce((best, item) => item[1] < best[1] ? item : best);
    if (id === from) return distance;
    unsettled.delete(id);
    for (const [other, previous] of unsettled) {
      const route = routeBetween(id, other);
      if (route && distance + route.minutes < previous) unsettled.set(other, distance + route.minutes);
    }
  }
  return Infinity;
}

export function surfaceBlock(state: GameState): string | undefined {
  if (!state.setupComplete || state.activeRaid !== null || state.onboardingStage === 'destiny') return 'Le voyage est fermé pendant cette phase.';
  if (state.narrativeStepId !== null) return 'Terminez la scène en cours.';
  if (state.city.pendingEvent || state.surface.travel) return 'Résolvez d’abord la rencontre en cours.';
}

export function cityAccessReason(state: GameState): string | undefined {
  if (state.surface.position !== CITY) return 'Rendez-vous en ville.';
  return surfaceBlock(state) ?? (cityBlocked(state.city, state.day) ? 'Les gardes ont fermé les services pour la journée.' : undefined);
}

export function serviceReason(state: GameState, id: string, minutes = 0, entering = false): string | undefined {
  const start = id === 'tavern' ? SURFACE_BALANCE.tavernOpen : SURFACE_BALANCE.researchOpen;
  const end = id === 'tavern' ? CITY_CLOCK_CLOSE_MINUTE : SURFACE_BALANCE.guildClose;
  const arrival = state.city.minuteOfDay + minutes;
  return cityAccessReason(state) ??
    (arrival < start || arrival > end || (entering && arrival === end) || state.city.minuteOfDay >= end
      ? `Service ouvert de ${start / 60} h à ${end / 60} h.`
      : undefined);
}

export function timeReason(state: GameState, minutes: number, destination = state.surface.position): string | undefined {
  const returnTrip = returnMinutes(state.surface, destination);
  if (state.city.minuteOfDay + minutes + returnTrip > CITY_CLOCK_CLOSE_MINUTE) {
    return returnTrip > 0 ? 'Temps insuffisant pour rentrer avant la nuit.' : 'La journée se termine à 20 h.';
  }
}

export function minutesRemainingBeforeNight(state: Pick<GameState, 'city' | 'surface'>): number {
  return Math.max(0, CITY_CLOCK_CLOSE_MINUTE - state.city.minuteOfDay - returnMinutes(state.surface));
}

export function travelMinutes(state: GameState, to: string): number {
  const nominal = routeBetween(state.surface.position, to)?.minutes ?? 0;
  return state.surface.legacyReturn && to === HOME ? Math.min(nominal, CITY_CLOCK_CLOSE_MINUTE - state.city.minuteOfDay) : nominal;
}

export function travelReason(state: GameState, to: string): string | undefined {
  const block = surfaceBlock(state);
  if (block) return block;
  if (to === state.surface.position) return 'Vous êtes déjà sur place.';
  if (!placeUnlocked(state.surface, to)) {
    return to === STONE ? 'Confirmez la piste de Pierre-Muette.' : 'Destination verrouillée.';
  }
  const route = routeBetween(state.surface.position, to);
  if (!route) return 'Aucune route directe depuis votre position.';
  return timeReason(state, travelMinutes(state, to), to);
}
