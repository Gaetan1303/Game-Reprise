import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import type { DialogueSession } from './state.js';
import { tsunadeChoiceBlockReason, tsunadeExpectedNpc, tsunadeQuestCompleted } from '../quests/tsunadeDebt.js';
import { TSUNADE_SCENARIO } from '../quests/tsunadeDebtScenario.js';
import { getTsunadeNarrativeInstance } from '../quests/tsunadeNarrativeState.js';
import { narrativeDto } from '../narrative/dto.js';

/** Choix génériques de la scène persistée, avec les reasons métier de l’UI existante. */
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
  const expectedNpc = tsunadeExpectedNpc(quest.nodeId);
  if (session.targetNpcId !== expectedNpc) return [];
  const instance = getTsunadeNarrativeInstance(state);
  if (instance === null) return [];
  const dto = narrativeDto(state, instance.id);
  if (dto.mode !== 'choice') return [];
  const node = TSUNADE_SCENARIO[quest.nodeId];
  return dto.choices.flatMap(choice => {
    const source = node?.choices.find(entry => entry.id === choice.id);
    if (!source) return [];
    const reason = tsunadeChoiceBlockReason(state, quest, source) ?? '';
    return [{
      id: `tsunade-quest-choice-${choice.id}`,
      label: choice.label,
      category: source.kind === 'structural' ? 'context' as const : source.kind === 'relationship' ? 'social' as const : 'information' as const,
      cost: choice.minutes === 0 ? 'Sans coût' : `${choice.minutes} min`,
      minutes: choice.minutes,
      chance: null,
      enabled: choice.enabled && reason === '',
      disabledReason: reason,
      requiresConfirmation: false,
    }];
  });
}
