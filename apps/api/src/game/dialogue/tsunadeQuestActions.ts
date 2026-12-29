import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import type { DialogueSession } from './state.js';
import { tsunadeChoiceBlockReason, tsunadeExpectedNpc, tsunadeQuestCompleted } from '../quests/tsunadeDebt.js';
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
  const expectedNpc = tsunadeExpectedNpc(quest.nodeId);
  if (session.targetNpcId !== expectedNpc) return [];
  return node.choices.map(choice => {
    const reason = tsunadeChoiceBlockReason(state, quest, choice) ?? '';
    return {
      id: `tsunade-quest-choice-${choice.id}`,
      label: choice.label,
      category: choice.kind === 'structural' ? 'context' : choice.kind === 'relationship' ? 'social' : 'information',
      cost: choice.minutes === 0 ? 'Sans coût' : `${choice.minutes} min`,
      minutes: choice.minutes,
      chance: null,
      enabled: reason === '',
      disabledReason: reason,
      requiresConfirmation: false,
    };
  });
}
