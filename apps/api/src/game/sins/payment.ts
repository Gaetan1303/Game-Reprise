import { quotePower, usePower } from '../soul/resources.js';
import type { GameState } from '../state/types.js';
import { SIN_ACT_COHERENCE_COST, SIN_BREAK_COHERENCE_COST } from './engine.js';

export function sinPayment(state: GameState, act: 'correction' | 'break' | 'fingers' | 'edge') {
  const action = 'sin:' + act;
  const costs = [
    { resource: 'coherence', amount: act === 'break' ? SIN_BREAK_COHERENCE_COST : SIN_ACT_COHERENCE_COST },
    { resource: 'resonance', amount: 0 },
  ] as const;
  const quote = quotePower(state, action, costs);
  const label = [`${quote.coherence} Cohérence`, quote.resonance && `${quote.resonance} Résonance`].filter(Boolean).join(' + ');
  return { reason: quote.reason, label, apply: <T>(effect: () => T) => usePower(state, action, costs, effect) };
}
