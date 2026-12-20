import type { GameState } from '../state/types.js';
import { progressionLedgerOf } from './rewards.js';
import type { ProgressionSpend } from './types.js';

type SpendRequest = Omit<ProgressionSpend, 'day'>;

/** Une acquisition a déjà validé ses prérequis métier avant cette mutation comptable. */
export function spendProgressionPoints(
  state: Pick<GameState, 'player' | 'day' | 'progression'>,
  request: SpendRequest,
): void {
  const { generalPoints, specializationPoints, statPoints, targetPathId } = request;
  if (![generalPoints, specializationPoints, statPoints].every(Number.isSafeInteger)) {
    throw new Error('Montant de progression invalide.');
  }
  const specialization = state.player.soul.specialization;
  const pathBalance = targetPathId ? specialization[targetPathId] ?? 0 : 0;
  if (specializationPoints !== 0 && !targetPathId) throw new Error('Voie de spécialisation requise.');
  if (state.player.skillPoints < generalPoints || state.player.statPoints < statPoints || pathBalance < specializationPoints) {
    throw new Error('Points de progression insuffisants.');
  }
  if (generalPoints === 0 && specializationPoints === 0 && statPoints === 0) return;
  state.player.skillPoints -= generalPoints;
  state.player.statPoints -= statPoints;
  if (targetPathId && specializationPoints !== 0) specialization[targetPathId] = pathBalance - specializationPoints;
  const ledger = progressionLedgerOf(state);
  (ledger.spending ??= []).push({ ...request, day: state.day });
}
