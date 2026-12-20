import type { GameState } from '../state/types.js';
import { runInTransaction } from '../state/rollback.js';

/** Rejoue une commande déjà validée sans réexécuter sa mutation métier. */
export function runReceiptedCommand<T, R>(
  state: GameState,
  scope: string,
  payload: Readonly<Record<string, unknown>>,
  operation: () => T,
  replay: (feedback?: Record<string, unknown>) => R,
  captureFeedback?: (result: T) => Record<string, unknown>,
): T | R {
  const commandId = payload.commandId;
  if (commandId !== undefined && (typeof commandId !== 'string' || commandId.length === 0 || commandId.length > 100)) {
    throw new Error('Identifiant de commande invalide.');
  }
  if (typeof commandId !== 'string') return runInTransaction(state, operation);
  const fingerprint = JSON.stringify([
    scope,
    Object.entries(payload).filter(([key]) => key !== 'commandId').sort(([a], [b]) => a.localeCompare(b)),
  ]);
  const id = `${scope}:${commandId}`;
  const previous = state.player.soul.receipts.find(entry => entry.id === id);
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new Error('Identifiant de commande déjà utilisé.');
    return replay(structuredClone(previous.feedback));
  }
  return runInTransaction(state, () => {
    const result = operation();
    const feedback = captureFeedback ? structuredClone(captureFeedback(result)) : undefined;
    state.player.soul.receipts.push({ id, fingerprint, ...(feedback === undefined ? {} : { feedback }) });
    return result;
  });
}
