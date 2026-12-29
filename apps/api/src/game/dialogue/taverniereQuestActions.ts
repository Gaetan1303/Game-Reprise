import type { DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import type { DialogueSession } from './state.js';
import { buildNpcChain, npcActionQuote } from '../npc/chain.js';
import {
  TAVERNIERE_SEDUCTION_REQUIRED,
  taverniereQuestCompleted,
  taverniereQuestStarted,
} from '../quests/taverniereQuest.js';

function questAction(
  id: string,
  label: string,
  minutes: number,
  enabled: boolean,
  disabledReason: string,
  cost = '',
  requiresConfirmation = true,
): DialogueActionDto {
  return {
    id,
    label,
    category: id === 'taverniere-quest-start' ? 'information' : 'context',
    cost,
    minutes,
    chance: null,
    enabled,
    disabledReason,
    requiresConfirmation,
  };
}

export function taverniereQuestActions(state: GameState, session: DialogueSession): DialogueActionDto[] {
  if (session.targetNpcId !== 'taverniere' || taverniereQuestCompleted(state)) return [];
  if (!taverniereQuestStarted(state)) {
    return [questAction('taverniere-quest-start', 'Découvrir son mariage avec Joran', 30, true, '', '30 min', false)];
  }

  const chain = buildNpcChain(state);
  const bond = chain.state('taverniere');
  const npc = chain.dto('taverniere');
  const seduced = bond.attachment >= TAVERNIERE_SEDUCTION_REQUIRED;
  const yandere = bond.attachment >= 100 && bond.convoitise >= 100;
  const unavailable = !chain.settings.ntrEnabled
    ? 'Le vol de PNJ est désactivé.'
    : npc.dead
      ? 'La Tavernière est morte.'
      : bond.brokenAtDay !== null
        ? 'La Tavernière a déjà vécu une rupture.'
        : bond.holderId !== 'joran' || chain.deadIds.includes('joran')
          ? 'Le mariage avec Joran n’est plus actif.'
          : !seduced
            ? `Séduis-la jusqu’à ${TAVERNIERE_SEDUCTION_REQUIRED} d’attachement.`
            : '';
  const breakQuote = npcActionQuote(state, 'break');
  const breakCost = breakQuote?.label ?? '4 COH';
  const breakResourceReason = breakQuote?.reason ?? '';
  const slaveReason = state.dungeon.slaves.size === 0 ? 'La voie espionnage exige au moins une esclave.' : '';

  return [
    questAction(
      'taverniere-quest-route-love',
      'Voie de l’amour : séduire La Tavernière et envoyer Joran dans la chevalerie',
      120,
      unavailable === '',
      unavailable,
      '2h',
    ),
    questAction(
      'taverniere-quest-route-neutral',
      'Voie neutre : séduire La Tavernière, briser le couple et faire de Joran ton ennemi',
      120,
      unavailable === '',
      unavailable,
      '2h',
    ),
    questAction(
      'taverniere-quest-route-yandere',
      'Voie yandere : la faire tuer Joran et absorber son âme',
      120,
      unavailable === '' && yandere && breakResourceReason === '',
      unavailable || breakResourceReason || (yandere ? '' : 'Exige 100 d’attachement et 100 de convoitise.'),
      `${breakCost} + 2h`,
    ),
    questAction(
      'taverniere-quest-route-espionage',
      'Voie espionnage : ton esclave séduit Joran et t’obtient un contact chez les chevaliers',
      180,
      unavailable === '' && slaveReason === '',
      unavailable || slaveReason,
      '3h',
    ),
  ];
}
