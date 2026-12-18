import type { SinId } from '../../../../../packages/content/src/index.js';
import { SIN_IDS, SIN_LABELS } from '../../../../../packages/content/src/index.js';
import { ensureCityState, pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';
import { grantTaint } from './engine.js';

export function isSinId(value: string): value is SinId {
  return (SIN_IDS as readonly string[]).includes(value);
}

/**
 * Souillure issue d'un acte de corruption. L'attribution est unique par `actKey`, soumise au
 * plafond quotidien de 12, et ajoute une ligne de journal quand des points sont réellement
 * accordés. Retourne la Souillure obtenue (0 si l'acte est déjà compté ou le plafond atteint).
 */
export function grantCorruptionTaint(
  state: GameState,
  sinId: SinId,
  amount: number,
  actKey: string,
  reason: string,
): number {
  const granted = grantTaint(state, sinId, amount, `corruption:${actKey}`);
  if (granted > 0) {
    pushCityLog(
      ensureCityState(state),
      state.day,
      'chaos',
      `Souillure · ${SIN_LABELS[sinId]} +${granted} (${reason}).`,
      state.nextId,
    );
  }
  return granted;
}
