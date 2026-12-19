import { heroClassArtwork } from '../../../../../packages/content/src/portraits.js';
import { SOCIAL_ACTIONS } from '../../../../../packages/content/src/dialogue/actions.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { npcPortrait } from '../npc/assets.js';
import { npcPortraitMood } from '../npc/perks.js';
import { npcAccessReason } from '../world/navigation.js';
import { SOCIAL_CONTEXTS } from '../relations/context.js';
import { suspicionTierLabel } from '../relations/suspicion.js';
import { socialOdds } from '../relations/modifiers.js';
import { buildNpcChain } from '../npc/chain.js';
import { YOU_CHARACTER_ID } from '../relations/types.js';
import { attemptsOf, contextOf, sessionRelation, type DialogueSession } from './state.js';
import { turnInActions } from './turnIn.js';
import type { GameState } from '../state/types.js';
import { urbanCompanionReady } from '../urban/combat.js';
import type { DialogueDto, DialogueActionDto } from '../../../../../packages/contracts/src/dialogue.js';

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
    if (action.id === 'end') {
      return { id: action.id, label: action.label, category: action.category, cost: action.costLabel, minutes: action.minutes, chance: null, enabled: true, disabledReason: '', requiresConfirmation: false };
    }
    if (action.id === 'apologize' && relation.hostility <= 0 && relation.suspicion <= 0) {
      return { id: action.id, label: action.label, category: action.category, cost: action.costLabel, minutes: action.minutes, chance: null, enabled: false, disabledReason: 'Rien à excuser pour le moment.', requiresConfirmation: false };
    }
    if (action.id === 'information' && session.targetNpcId !== 'ino') {
      return { id: action.id, label: action.label, category: action.category, cost: action.costLabel, minutes: action.minutes, chance: null, enabled: false, disabledReason: 'Seul le réseau des Ombres vend des renseignements.', requiresConfirmation: false };
    }
    const timeReason = action.minutes > 0 ? npcAccessReason(state, session.targetNpcId, action.minutes) : undefined;
    if (timeReason) {
      return { id: action.id, label: action.label, category: action.category, cost: action.costLabel, minutes: action.minutes, chance: null, enabled: false, disabledReason: timeReason, requiresConfirmation: action.requiresConfirmation };
    }
    const lustAction = action.delegate === 'npc-lust-act';
    if (lustAction) {
      const contextAllowed = context.type !== 'PUBLIC';
      // L’emprise ouvre le mode « break » même avant le palier amoureux.
      // Sans hypnose, seuls les liens attiré/amoureux/yandere donnent accès au LUST.
      const act = npcState.acts.find((entry) => entry.id === action.act);
      const enabled = contextAllowed && act?.enabled === true;
      return {
        id: action.id, label: action.label, category: action.category, cost: action.costLabel, minutes: action.minutes,
        chance: null, enabled, disabledReason: contextAllowed ? (act?.why ?? 'Acte LUST inconnu.') : 'Contexte prive requis.',
        requiresConfirmation: action.requiresConfirmation,
      };
    }
    const odds = socialOdds({ actionId: action.id, relation, context, attemptsToday: attemptsOf(session, action.id) });
    const deterministic = action.delegate === 'none' || action.category === 'social';
    return {
      id: action.id,
      label: action.label,
      category: action.category,
      cost: action.costLabel,
      minutes: action.minutes,
      chance: deterministic ? Math.round(odds.chance * 100) : Math.round(odds.chance * 100),
      enabled: true,
      disabledReason: '',
      requiresConfirmation: action.requiresConfirmation,
    };
  }).filter((action) => !action.id.startsWith('lust-') || action.enabled);

  return {
    dialogueId: session.dialogueId,
    revision: session.revision,
    status: session.status,
    locationId: session.locationId,
    locationName: locationNameOf(session.locationId),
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
    actions: [...turnInActions(session), ...actions, ...(urbanCompanionReady(state) && !state.city.pendingEvent && !state.surface.travel &&
      state.surface.position !== 'helliyard' ? [{ id: 'attack', label: 'Attaquer', category: 'social' as const, cost: '', minutes: 0, chance: null, enabled: true, disabledReason: '', requiresConfirmation: false }] : [])],
    line: session.pendingIncident?.line ?? '',
  };
}

export function dialogueDtoOrThrow(state: GameState): DialogueDto {
  const session = state.dialogue;
  if (session === undefined || session === null) {
    throw new Error('Aucune session de dialogue.');
  }
  return dialogueDto(state, session);
}
