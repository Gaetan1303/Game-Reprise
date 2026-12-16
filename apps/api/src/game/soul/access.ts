import type { GameState } from '../state/types.js';

export function sanctuaryReason(state: GameState): string | undefined {
  if (!state.setupComplete || !state.storyFlags.PROLOGUE_DONE || !state.player.soul.origin) {
    return 'Le Sanctuaire s’ouvre après le Premier Éveil et le prologue.';
  }
  if (state.surface.position !== 'helliyard') return 'Revenez à Helliyard pour atteindre le Sanctuaire.';
  if (state.activeRaid || state.city.pendingEvent || state.surface.travel) return 'Terminez la rencontre ou le voyage en cours.';
}

export function preparationReason(state: GameState): string | undefined {
  return sanctuaryReason(state) ??
    (state.activeView !== 'sanctuary' ? 'Rendez-vous au Sanctuaire pour modifier la préparation.' :
      state.player.soul.operation || state.player.soul.ritual ? 'L’autel est occupé.' : undefined);
}

export function openSanctuaryCommand(state: GameState) {
  const reason = sanctuaryReason(state);
  if (reason) throw new Error(reason);
  state.activeView = 'sanctuary';
}
