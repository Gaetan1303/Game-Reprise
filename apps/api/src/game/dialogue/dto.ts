import { contextualDialogueActions } from './contextActions.js';
import { townLocationArtwork } from '../dto/town.js';
import { heroClassArtwork } from '../../../../../packages/content/src/portraits.js';
import { SOCIAL_ACTIONS } from '../../../../../packages/content/src/dialogue/actions.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { npcPortrait } from '../npc/assets.js';
import { npcPortraitMood } from '../npc/perks.js';
import { npcAccessReason, npcLustContextReason } from '../world/navigation.js';
import { minutesRemainingBeforeNight } from '../world/rules.js';
import { SOCIAL_CONTEXTS } from '../relations/context.js';
import { suspicionTierLabel } from '../relations/suspicion.js';
import { socialOdds } from '../relations/modifiers.js';
import { buildNpcChain, npcActionQuote } from '../npc/chain.js';
import { NPC_INFORMATION_COST } from '../state/definitions.js';
import { YOU_CHARACTER_ID } from '../relations/types.js';
import { attemptsOf, contextOf, sessionRelation, type DialogueSession } from './state.js';
import { turnInActions } from './turnIn.js';
import { tsunadeQuestActions } from './tsunadeQuestActions.js';
import { taverniereQuestActions } from './taverniereQuestActions.js';
import type { GameState } from '../state/types.js';
import { urbanBattleBlockReason } from '../urban/combat.js';
import type { DialogueDto, DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import { TSUNADE_SCENARIO } from '../quests/tsunadeDebtScenario.js';
import { tsunadeSecretQuestDto } from '../quests/tsunadeDebt.js';

const TSUNADE_CLUE_LABELS: Readonly<Record<string, string>> = {
  'table-pattern': 'Un détail étrange à la table', 'losses-ongoing': 'Les pertes durent depuis un moment',
  'underground-games': 'Une piste vers les parties clandestines', 'marked-card': 'Une carte marquée',
  'taverniere-testimony': 'Le témoignage de la tavernière', 'due-date': 'Un billet d’échéance',
  'cartel-rumor': 'Une rumeur sur le cartel', 'debt-500': 'Le montant annoncé : 500 pièces',
  'casino-location': 'L’adresse de l’arrière-salle', 'contract-copy': 'Une copie partielle du contrat',
  'dealer-method': 'La méthode du croupier', 'staff-testimony': 'Le témoignage du personnel', 'marraine-identity': 'Le nom de la responsable',
  'soul-contract': 'Le contrat d’âme', 'debt-ledger': 'Le détail des comptes', 'ledger-proof': 'Une preuve dans les livres',
};

/**
 * DTO léger de dialogue : portraits résolus, jauges visibles, actions avec
 * coûts et chances accessibles, raisons de verrouillage. Aucune statistique
 * cachée du PNJ n'est exposée.
 */

function locationNameOf(locationId: string): string {
  return locationId === 'helliyard' ? 'Helliyard' : locationId;
}

export function dialogueDto(state: GameState, session: DialogueSession): DialogueDto {
  const npcDef = npcDefinitionById(session.targetNpcId);
  const npcName = npcDef?.name ?? session.targetNpcId;
  const relation = sessionRelation(state, session);
  const context = contextOf(session);
  const heroPortrait = state.player.customPortraitUrl ?? heroClassArtwork(state.player.originId ?? 'dimensional-architect');
  const npcState = buildNpcChain(state).dto(session.targetNpcId);
  const targetPortrait = npcPortrait(session.targetNpcId, npcPortraitMood(npcState));

  const actions: DialogueActionDto[] = SOCIAL_ACTIONS.map((action) => {
    const quote = npcActionQuote(state, action.id);
    const cost = quote ? [quote.label, action.minutes && action.costLabel].filter(Boolean).join(' + ') : action.costLabel;
    if (action.id === 'end') {
      return { id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes, chance: null, enabled: true, disabledReason: '', requiresConfirmation: false };
    }
    if (action.id === 'apologize' && (relation.hostility <= 0 && relation.suspicion <= 0 || attemptsOf(session, action.id) >= 1)) {
      return { id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes, chance: null, enabled: false, disabledReason: 'Rien à excuser pour le moment.', requiresConfirmation: false };
    }
    if (action.id === 'information' && session.targetNpcId !== 'ino') {
      return { id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes, chance: null, enabled: false, disabledReason: 'Seul le réseau des Ombres vend des renseignements.', requiresConfirmation: false };
    }
    const timeReason = npcAccessReason(state, session.targetNpcId, action.minutes);
    if (timeReason) {
      return { id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes, chance: null, enabled: false, disabledReason: timeReason, requiresConfirmation: action.requiresConfirmation };
    }
    const chainActionId = action.delegate.startsWith('npc-seduce') ? 'seduce'
      : action.delegate === 'npc-hypnotize' ? 'hypnotize' : undefined;
    const chainAction = npcState.actions.find(entry => entry.id === chainActionId);
    const service = action.delegate === 'npc-service-quest' ? 'quest'
      : action.delegate === 'npc-service-rumor' ? 'rumor'
      : action.delegate === 'npc-service-info' ? 'sell-information' : undefined;
    const reason = chainAction && !chainAction.enabled ? chainAction.why
      : service && !npcDef?.services?.includes(service) ? 'Ce personnage ne propose pas ce service.'
      : service === 'sell-information' && state.dungeon.gold < NPC_INFORMATION_COST ? 'Or insuffisant.'
      : quote?.reason;
    if (reason) {
      return { id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes,
        chance: null, enabled: false, disabledReason: reason, requiresConfirmation: action.requiresConfirmation };
    }
    const lustAction = action.delegate === 'npc-lust-act';
    if (lustAction) {
      const contextReason = npcLustContextReason(state, session.targetNpcId);
      // L’emprise ouvre le mode « break » même avant le palier amoureux.
      // Sans hypnose, seuls les liens attiré/amoureux/yandere donnent accès au LUST.
      const act = npcState.acts.find((entry) => entry.id === action.act);
      const enabled = contextReason === undefined && act?.enabled === true;
      return {
        id: action.id, label: action.label, category: action.category, cost, minutes: action.minutes,
        chance: null, enabled, disabledReason: contextReason ?? act?.why ?? 'Acte LUST inconnu.',
        requiresConfirmation: action.requiresConfirmation,
      };
    }
    const odds = socialOdds({ actionId: action.id, relation, context, attemptsToday: attemptsOf(session, action.id) });
    let chance = Math.round(odds.chance * 100);
    if (action.delegate.startsWith('npc-seduce') && chainAction?.chance !== null && chainAction?.chance !== undefined) {
      const bonus = action.delegate === 'npc-seduce-gift' ? NTR_TUNING.seduce.giftBonus
        : action.delegate === 'npc-seduce-tete' ? NTR_TUNING.seduce.teteATeteBonus : 0;
      chance = Math.min(NTR_TUNING.seduce.maxChance, chainAction.chance + bonus);
    } else if (action.delegate === 'npc-hypnotize' && chainAction?.chance !== null && chainAction?.chance !== undefined) {
      chance = chainAction.chance;
    }
    return {
      id: action.id,
      label: action.label,
      category: action.category,
      cost,
      minutes: action.minutes,
      chance,
      enabled: true,
      disabledReason: '',
      requiresConfirmation: action.requiresConfirmation,
    };
  });

  return {
    resources: { gold: state.dungeon.gold.toString(), coherence: state.player.soul.coherence, mana: state.player.mana },
    dialogueId: session.dialogueId,
    revision: session.revision,
    status: session.status,
    locationId: session.locationId,
    locationName: locationNameOf(session.locationId),
    background: townLocationArtwork(session.locationId),
    context: { type: session.contextType, label: SOCIAL_CONTEXTS[session.contextType].label, witnesses: SOCIAL_CONTEXTS[session.contextType].witnesses },
    you: {
      characterId: YOU_CHARACTER_ID,
      name: state.player.name,
      title: 'Héritier des Marches',
      portrait: heroPortrait,
    },
    target: {
      characterId: session.targetCharacterId,
      name: npcName,
      title: npcDef?.role ?? '',
      portrait: targetPortrait,
      status: { stage: npcState.stage, hypnoActive: npcState.hypnoActive, geassed: npcState.geassed, attachment: npcState.attachment, convoitise: npcState.convoitise },
    },
    relation: {
      familiarity: relation.familiarity,
      trust: relation.trust,
      affinity: relation.affinity,
      suspicion: relation.suspicion,
      suspicionLabel: suspicionTierLabel(relation.suspicion),
      encounterCount: relation.encounterCount,
      topics: [...relation.discoveredTopics],
    },
    speaker: session.history.at(-1)?.speaker === 'narration' ? '' : session.history.at(-1)?.speaker ?? '',
    text: session.history.at(-1)?.text ?? '',
    history: session.history.map((entry) => ({ ...entry })),
    actions: [...turnInActions(session), ...tsunadeQuestActions(state, session), ...taverniereQuestActions(state, session), ...actions, ...contextualDialogueActions(state, session.targetNpcId).map(({ execute, ...action }) => { void execute; return action; }), ...(urbanBattleBlockReason(state, session.targetNpcId) === null
      ? [{ id: 'attack', label: 'Attaquer', category: 'social' as const, cost: '', minutes: 0, chance: null, enabled: true, disabledReason: '', requiresConfirmation: false }] : [])],
    line: session.pendingIncident?.line ?? '',
    ...(state.tsunadeDebt && (session.targetNpcId === 'tsunade' || session.targetNpcId === 'marraine') ? {
      quest: {
        id: 'tsunade-debt' as const,
        chapter: state.tsunadeDebt.chapter,
        nodeId: state.tsunadeDebt.nodeId,
        secretQuest: tsunadeSecretQuestDto(state),
        objective: TSUNADE_SCENARIO[state.tsunadeDebt.nodeId]?.objective ?? 'Reprendre depuis le checkpoint.',
        minutesRemaining: minutesRemainingBeforeNight(state),
        clues: state.tsunadeDebt.clues.map(id => ({ id, label: TSUNADE_CLUE_LABELS[id] ?? 'Indice consigné' })),
        tokens: state.tsunadeDebt.tokens,
        game: state.tsunadeDebt.casinoRound?.game ?? null,
        playerCards: [...(state.tsunadeDebt.casinoRound?.playerCards ?? [])],
        dealerCards: state.tsunadeDebt.casinoRound?.turn === 'finished' ? [...state.tsunadeDebt.casinoRound.dealerCards] : null,
        result: state.tsunadeDebt.casinoRound?.result ?? null,
      },
    } : {}),
  };
}

export function dialogueDtoOrThrow(state: GameState): DialogueDto {
  const session = state.dialogue;
  if (session === undefined || session === null) {
    throw new Error('Aucune session de dialogue.');
  }
  return dialogueDto(state, session);
}
