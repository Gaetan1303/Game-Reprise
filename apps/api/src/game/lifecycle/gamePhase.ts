/** Business lifecycle only; `activeView` remains a UI concern. */
export type GamePhase = 'setup' | 'management' | 'raid' | 'raid-result';

export interface LifecycleState {
  setupComplete: boolean;
  activeRaid: { complete: boolean } | null;
}

export function gamePhaseOf(state: LifecycleState): GamePhase {
  if (!state.setupComplete) return 'setup';
  if (state.activeRaid === null) return 'management';
  return state.activeRaid.complete ? 'raid-result' : 'raid';
}
