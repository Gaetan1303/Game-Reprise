import type { GameState } from '../state/types.js';
import type { TsunadeChoiceDefinition } from './tsunadeDebtScenario.js';
import type { TsunadeDebtState } from './tsunadeDebtState.js';
import { registerEffect, registerPredicate } from '../narrative/engine.js';
import { currentGameState } from '../narrative/runtime.js';
import { TSUNADE_SCENARIO } from './tsunadeDebtScenario.js';
import {
  tsunadeNarrativeStatus,
  tsunadeNarrativeVariables,
  tsunadeNarrativeWait,
} from './tsunadeNarrativeState.js';

export interface TsunadeNarrativeBusiness {
  blockReason(state: GameState, quest: TsunadeDebtState, choice: TsunadeChoiceDefinition): string | null;
  applyChoice(state: GameState, payload: Readonly<Record<string, unknown>>): { line: string };
}

/** Enregistre les ponts métier ; appelé à chaque entrée pour tolérer un reset de tests. */
export function registerTsunadeNarrativeAdapter(business: TsunadeNarrativeBusiness): void {
  registerPredicate('tsunade-choice-enabled', (context, _id, args) => {
    const state = currentGameState();
    const quest = state?.tsunadeDebt;
    if (state === undefined || quest == null) return false;
    const choice = TSUNADE_SCENARIO[context.instance.nodeId]?.choices
      .find((entry) => entry.id === args.choiceId);
    return choice === undefined ? false : business.blockReason(state, quest, choice) === null;
  });

  registerEffect('tsunade-choice', (context, effect) => {
    const state = currentGameState();
    if (state === undefined) return false;
    const choiceId = String(effect.args.choiceId);
    const result = business.applyChoice(state, {
      nodeId: context.instance.nodeId,
      choiceId,
    });
    const quest = state.tsunadeDebt;
    if (quest == null) return false;
    context.instance.variables = {
      ...tsunadeNarrativeVariables(quest),
      lastLine: result.line,
    };
    context.instance.activity = quest.casinoRound;
    return {
      nodeId: quest.nodeId,
      status: tsunadeNarrativeStatus(quest),
      wait: tsunadeNarrativeWait(state, quest),
    };
  });
}
