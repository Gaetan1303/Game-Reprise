import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import type { DialogueSession } from './state.js';
import {
  tsunadeQuestStarted,
  tsunadeQuestCompleted,
  TSUNADE_QUEST_FLAGS,
  TSUNADE_DEBT_AMOUNT,
} from '../quests/tsunadeDebt.js';
import { hasStoryFlag } from '../systems/narrative.js';

const QUEST_NPCS = new Set(['tsunade', 'marraine']);

/**
 * Actions de quête de dette de Tsunade, ajoutées dynamiquement au DTO de
 * dialogue quand on parle à Tsunade ou à la Marraine.
 */
export function tsunadeQuestActions(state: GameState, session: DialogueSession): DialogueActionDto[] {
  if (!QUEST_NPCS.has(session.targetNpcId)) return [];
  if (tsunadeQuestCompleted(state)) return [];

  const actions: DialogueActionDto[] = [];
  const started = tsunadeQuestStarted(state);
  const debtCollected = hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected);

  if (!started) {
    actions.push({
      id: 'tsunade-quest-start',
      label: 'Écouter son problème de dette',
      category: 'information',
      cost: '30 min',
      minutes: 30,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: false,
    });
    return actions;
  }

  if (!debtCollected) {
    actions.push({
      id: 'tsunade-quest-collect-debt',
      label: `Récupérer la dette (${TSUNADE_DEBT_AMOUNT} or)`,
      category: 'exchange',
      cost: `${TSUNADE_DEBT_AMOUNT} or`,
      minutes: 60,
      chance: null,
      enabled: state.dungeon.gold >= TSUNADE_DEBT_AMOUNT,
      disabledReason: state.dungeon.gold >= TSUNADE_DEBT_AMOUNT ? '' : 'Or insuffisant.',
      requiresConfirmation: true,
    });
    return actions;
  }

  // Dette recoverée : proposer les 4 voies.
  actions.push(
    {
      id: 'tsunade-quest-route-love',
      label: 'Voie de l’amour : tuer la Marraine, libérer Tsunade',
      category: 'context',
      cost: '2h',
      minutes: 120,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: true,
    },
    {
      id: 'tsunade-quest-route-neutral-takeover',
      label: 'Voie neutre : prendre le contrôle du cartel',
      category: 'context',
      cost: '3h',
      minutes: 180,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: true,
    },
    {
      id: 'tsunade-quest-route-neutral-destroy',
      label: 'Voie neutre : détruire le cartel',
      category: 'context',
      cost: '3h',
      minutes: 180,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: true,
    },
    {
      id: 'tsunade-quest-route-betrayal',
      label: 'Voie de la trahison : s’allier à la Marraine, asservir Tsunade',
      category: 'context',
      cost: '2h',
      minutes: 120,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: true,
    },
    {
      id: 'tsunade-quest-route-domination',
      label: 'Voie de la domination : devenir le Roi du casino',
      category: 'context',
      cost: '4h',
      minutes: 240,
      chance: null,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: true,
    },
  );
  return actions;
}
