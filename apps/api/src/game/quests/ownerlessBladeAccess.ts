import type { GameState } from '../state/types.js';

export const OWNERLESS_BLADE_SCENARIO_ID = 'ownerless-blade';
export const OWNERLESS_STARTED_FLAG = 'OWNERLESS_STARTED';
export const OWNERLESS_COMPLETED_FLAG = 'OWNERLESS_COMPLETED';
export const OWNERLESS_ABANDONED_FLAG = 'OWNERLESS_ABANDONED';
export const OWNERLESS_UNLOCK_FLAGS = {
  peace: 'OWNERLESS_UNLOCK_PEACE_CHAIN',
  blackOrder: 'OWNERLESS_UNLOCK_BLACK_ORDER',
  clanWar: 'OWNERLESS_UNLOCK_CLAN_WAR',
  palace: 'OWNERLESS_UNLOCK_PALACE',
} as const;

export function ownerlessBladeStartBlockReason(state: GameState): string | undefined {
  if (!state.setupComplete || !state.storyFlags.PROLOGUE_DONE) return 'La quête nécessite la fin du prologue.';
  if (state.surface.position !== 'city') return 'L’enquête commence en ville.';
  if (state.urbanBattle || state.activeRaid) return 'Résolvez d’abord la rencontre en cours.';
  if (state.storyFlags[OWNERLESS_COMPLETED_FLAG]) return 'Cette quête est déjà terminée.';
  if (state.storyFlags[OWNERLESS_ABANDONED_FLAG]) return 'Cette quête a été abandonnée.';
  const active = state.narrative?.instances.some(instance =>
    instance.scenarioId === OWNERLESS_BLADE_SCENARIO_ID &&
    (instance.status === 'active' || instance.status === 'waiting'));
  if (active) return 'Une instance de cette quête est déjà active.';
  return undefined;
}
