import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import type { DialogueSession } from './state.js';
import { tsunadeQuestCompleted } from '../quests/tsunadeDebt.js';
import { TSUNADE_SCENARIO } from '../quests/tsunadeDebtScenario.js';

/** Choices from the current persisted scene are the only quest actions exposed. */
export function tsunadeQuestActions(state: GameState, session: DialogueSession): DialogueActionDto[] {
  const quest = state.tsunadeDebt;
  if (!quest) {
    if (session.targetNpcId !== 'tsunade' || tsunadeQuestCompleted(state)) return [];
    return [{
      id: 'tsunade-quest-start', label: 'Lui demander ce qui se passe', category: 'information',
      cost: 'Sans coût', minutes: 0, chance: null, enabled: true, disabledReason: '', requiresConfirmation: false,
    }];
  }
  if (quest.status !== 'active') return [];
  const node = TSUNADE_SCENARIO[quest.nodeId];
  if (!node) return [];
  const expectedNpc = node.chapter === 4 || node.chapter === 5 ? 'marraine' : 'tsunade';
  if (session.targetNpcId !== expectedNpc) return [];
  return node.choices
    .filter(choice => choice.id !== 'tsunade.c2.talk' || quest.clues.length >= 2)
    .filter(choice => choice.id !== 'tsunade.c5.control-casino' || quest.decisions.spiedOnCartel === true && quest.decisions.casinoBypassed !== true && quest.decisions.casinoChoice !== undefined)
    .map(choice => {
      const needsTokens = choice.id === 'tsunade.c3.blackjack' || choice.id === 'tsunade.c3.dice';
      const tokensOk = !needsTokens || quest.tokens >= 2;
      const revealReady = choice.next !== 'ch2.reveal' || quest.clues.length >= 2;
      const goldOk = choice.id !== 'tsunade.c5.retake' || state.dungeon.gold >= 500n;
      return {
        id: `tsunade-quest-choice-${choice.id}`,
        label: choice.label,
        category: choice.kind === 'structural' ? 'context' : choice.kind === 'relationship' ? 'social' : 'information',
        cost: choice.minutes === 0 ? 'Sans coût' : `${choice.minutes} min`,
        minutes: choice.minutes,
        chance: null,
        enabled: tokensOk && revealReady && goldOk,
        disabledReason: !tokensOk ? 'Jetons insuffisants.' : !revealReady ? 'Recoupe encore des indices.' : !goldOk ? 'Il te faut 500 or disponibles pour garantir les comptes.' : '',
        requiresConfirmation: false,
      };
    });
}
