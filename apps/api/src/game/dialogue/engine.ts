import { contextualDialogueActions } from './contextActions.js';
import { canonicalNpcId, npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { socialActionById } from '../../../../../packages/content/src/dialogue/actions.js';
import { npcAccessReason, npcLustContextReason } from '../world/navigation.js';
import { consumeDayMinutes } from '../city/state.js';
import { npcHypnotizeCommand, npcLustActCommand, npcRoll, npcSeduceCommand, npcServiceCommand } from '../commands/npc.js';
import { applyRelationDelta, recordGift, recordInteraction } from '../relations/engine.js';
import { detectSuspicionTierCrossing, suspicionTierIndex } from '../relations/suspicion.js';
import { resolveIncident } from '../relations/incidents.js';
import { resolveSuspicionTierEvent } from '../relations/suspicionEvents.js';
import { startUrbanBattle, urbanBattleBlockReason } from '../urban/combat.js';
import { relationImpactFor, socialOdds } from '../relations/modifiers.js';
import { pickNpcLine, pickServiceLine } from './voices.js';
import { TURN_IN_NPC_ID, TURN_IN_PREFIX, applyTurnInChoice, resumeTurnIn, suspendOpenTurnIn } from './turnIn.js';
import { tsunadeExpectedNpc, tsunadeQuestStartCommand, tsunadeQuestChoiceCommand } from '../quests/tsunadeDebt.js';
import { taverniereQuestStartCommand, taverniereQuestRouteCommand } from '../quests/taverniereQuest.js';
import { reconcileTsunadeMarrainePresence, TSUNADE_MARRAINE_ABSENCE_EPILOGUE } from '../quests/tsunadeDebtBattle.js';
import { TSUNADE_SCENARIO } from '../quests/tsunadeDebtScenario.js';

import type { GameState } from '../state/types.js';
import {
  appendLine,
  closeDialogue,
  contextOf,
  countAttempt,
  currentDialogue,
  attemptsOf,
  openDialogue,
  sessionRelation,
  touchDialogue,
  type DialogueSession,
} from './state.js';

/**
 * Exécution d'une action sociale : validations, coûts consommés une seule fois,
 * tirage déterministe, impacts relationnels, suspicion et incidents.
 * Les mécaniques NTR (séduction, hypnose, tête-à-tête, services) délèguent aux
 * commandes métier existantes — aucune règle dupliquée.
 */

export interface DialogueActionOutcome {
  line: string;
  incidentTriggered: boolean;
  actionScene?: { image: string; label: string; animation: 'geass' | 'lust' };
}

function requireActiveSession(state: GameState, dialogueId: unknown, revision: unknown): DialogueSession {
  const session = currentDialogue(state);
  if (session === null || session.status !== 'ACTIVE') {
    throw new Error('Aucune conversation active.');
  }
  if (typeof dialogueId !== 'string' || dialogueId !== session.dialogueId) {
    throw new Error('Session de dialogue inconnue.');
  }
  if (typeof revision !== 'number' || revision !== session.revision) {
    throw new Error('Écran de dialogue obsolète : actualisez la conversation.');
  }
  return session;
}

function npcNameOf(npcId: string): string {
  return npcDefinitionById(npcId)?.name ?? npcId;
}

/** Variation stable des répliques, sans consommer un tirage de gameplay. */
function voiceRoll(state: GameState, session: DialogueSession): number {
  return ((state.day * 137 + state.clockTick() * 37 + session.revision * 71 + session.history.length * 19) % 997) / 997;
}

function gainPublicSuspicion(state: GameState, session: DialogueSession, publicSuspicion: number): void {
  if (publicSuspicion <= 0) return;
  const context = contextOf(session);
  const gain = Math.round(publicSuspicion * context.publicSuspicionMultiplier);
  if (gain <= 0) return;
  applyRelationDelta(state, 'you', session.targetCharacterId, {
    dimension: 'suspicion',
    delta: gain,
    reason: 'action visible',
  });
}

/**
 * Après un échec, vérifie le palier de suspicion personnelle : l'incident se résout
 * au franchissement du palier « Incident » (une seule fois par franchissement), que la
 * hausse vienne de la suspicion publique ou des seuls impacts relationnels de l'échec
 * (échecs de discussion, contexte privé où la suspicion publique est nulle).
 */
export function resolveSuspicionIncident(state: GameState, session: DialogueSession): void {
  const relation = sessionRelation(state, session);
  const pending = relation.pendingConfrontation;
  // A refused battle must leave the threshold pending for the next evaluation.
  if (pending || relation.suspicion >= 100 && relation.suspicionTierCrossed < 5) {
    const guarded = pending ? pending === 'guard-call' : contextOf(session).guardsPresent;
    relation.pendingConfrontation = guarded ? 'guard-call' : 'attack';
    if (guarded && state.surface.position === 'city') {
      const location = state.surface.service ?? state.surface.district;
      if (location) state.surface.knownNpcs.kaede = location;
    }
    if (urbanBattleBlockReason(state, guarded ? 'kaede' : session.targetNpcId) !== null) {
      appendLine(state, session, 'narration', 'La tension reste entière ; la confrontation est en attente.');
      return;
    }
  }
  const crossing = pending ? { index: 5, escalated: true } : detectSuspicionTierCrossing(relation);
  if (crossing === null) return;
  if (!crossing.escalated) {
    // Paliers 1 à 4 : un événement de contenu (rumeur, distance, avertissement…), pas un incident.
    const event = resolveSuspicionTierEvent(state, relation, contextOf(session), npcNameOf(session.targetNpcId), crossing.index);
    if (event !== null) appendLine(state, session, 'narration', event.line);
    return;
  }
  const context = contextOf(session);
  const character = state.dungeon.characters.get(session.targetCharacterId);
  const resolution = resolveIncident(
    state,
    relation,
    relation.pendingConfrontation ? { ...context, guardsPresent: relation.pendingConfrontation === 'guard-call' } : context,
    npcNameOf(session.targetNpcId),
    character?.personality.temperament ?? 'unknown',
  );
  appendLine(state, session, npcNameOf(session.targetNpcId), resolution.line);
  recordInteraction(state, relation, 'incident', `Incident : ${resolution.reaction}.`, () => state.nextId());
  session.pendingIncident = { line: resolution.line, closesDialogue: resolution.closesDialogue };
  if (resolution.closesDialogue && !suspendOpenTurnIn(state, session)) closeDialogue(state, session);
  if (resolution.reaction === 'guard-call') triggerGuardBattle(state, session);
  else triggerNpcSuspicionAttack(state, session);
  if (state.urbanBattle) {
    delete relation.pendingConfrontation;
    relation.suspicionTierCrossed = suspicionTierIndex(relation.suspicion);
  }
}

/** Expulsion : le joueur est reconduit de l'établissement (taverne, guilde…) au quartier de la ville. */
/**
 * Appel de la garde : combat contre Kaede si le héros peut réellement se battre.
 * Ne lève jamais : un refus (autre événement en cours…) laisse l'incident
 * résolu tel quel au lieu d'annuler toute l'action de dialogue dans la transaction.
 */
export function triggerGuardBattle(state: GameState, session: DialogueSession): void {
  if (state.surface.position !== 'city') return;
  const guardLocation = state.surface.service ?? state.surface.district;
  if (!guardLocation) return;
  state.surface.knownNpcs.kaede = guardLocation;
  if (urbanBattleBlockReason(state, 'kaede') === null) {
    startUrbanBattle(state, 'kaede', 'suspicion');
    return;
  }
  appendLine(state, session, 'narration', 'La garde arrive, mais un autre événement empêche le combat.');
}

function triggerNpcSuspicionAttack(state: GameState, session: DialogueSession): void {
  if (urbanBattleBlockReason(state, session.targetNpcId) === null) {
    startUrbanBattle(state, session.targetNpcId, 'suspicion');
    return;
  }
  appendLine(state, session, 'narration', 'Elle passe à l’attaque, mais un autre événement empêche le combat.');
}

/** Conséquences sociales d'un échec : suspicion publique (selon le contexte), puis incident éventuel. */
function onFailedAction(state: GameState, session: DialogueSession, publicSuspicion: number): void {
  gainPublicSuspicion(state, session, publicSuspicion);
  resolveSuspicionIncident(state, session);
}

function applyImpact(state: GameState, session: DialogueSession, actionId: string, success: boolean): void {
  const impact = relationImpactFor(actionId, success);
  for (const [dimension, delta] of Object.entries(impact)) {
    applyRelationDelta(state, 'you', session.targetCharacterId, {
      dimension: dimension as import('../relations/types.js').RelationDimension,
      delta,
      reason: `${actionId}:${success ? 'success' : 'failure'}`,
    });
  }
}

export function executeDialogueAction(
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
): DialogueActionOutcome {
  const session = requireActiveSession(state, payload.dialogueId, payload.revision);
  const relationBefore = sessionRelation(state, session);
  if (relationBefore.pendingConfrontation || relationBefore.suspicion >= 100 && relationBefore.suspicionTierCrossed < 5) {
    resolveSuspicionIncident(state, session);
    if (state.urbanBattle) return { line: session.pendingIncident?.line ?? '', incidentTriggered: true };
  }
  const actionId = typeof payload.actionId === 'string' ? payload.actionId : '';
  if (actionId.startsWith(TURN_IN_PREFIX)) {
    const blocked = npcAccessReason(state, session.targetNpcId, 0);
    if (blocked) throw new Error(blocked);
    return applyTurnInChoice(state, session, actionId);
  }
  // Actions de quête de dette de Tsunade (gérées dynamiquement, hors catalogue).
  if (actionId.startsWith('tsunade-quest-')) {
    if (session.targetNpcId !== 'tsunade' && session.targetNpcId !== 'marraine') {
      throw new Error('Cette histoire se joue avec Tsunade et, après sa révélation, la Marraine.');
    }
    const blocked = npcAccessReason(state, session.targetNpcId, 0);
    if (blocked) throw new Error(blocked);
    let result: { line: string };
    if (actionId === 'tsunade-quest-start') {
      if (session.targetNpcId !== 'tsunade') throw new Error('Tsunade doit être présente pour ouvrir cette conversation.');
      result = tsunadeQuestStartCommand(state);
    } else if (actionId.startsWith('tsunade-quest-choice-')) {
      const choiceId = actionId.slice('tsunade-quest-choice-'.length);
      const quest = state.tsunadeDebt;
      const expectedNpc = quest ? tsunadeExpectedNpc(quest.nodeId) : 'tsunade';
      if (session.targetNpcId !== expectedNpc) throw new Error('Cette scène doit être reprise avec son personnage prévu.');
      result = tsunadeQuestChoiceCommand(state, { choiceId, nodeId: quest?.nodeId });
    } else {
      throw new Error(`Action de quête inconnue : ${actionId}.`);
    }
    appendLine(state, session, 'narration', result.line);
    touchDialogue(state, session);
    return { line: result.line, incidentTriggered: false };
  }
  if (actionId.startsWith('taverniere-quest-')) {
    if (session.targetNpcId !== 'taverniere') throw new Error('Cette quête se déroule avec La Tavernière.');
    const blocked = npcAccessReason(state, session.targetNpcId, 0);
    if (blocked) throw new Error(blocked);
    let result: { line: string };
    if (actionId === 'taverniere-quest-start') {
      result = taverniereQuestStartCommand(state);
    } else if (actionId === 'taverniere-quest-route-love') {
      result = taverniereQuestRouteCommand(state, { route: 'love' });
    } else if (actionId === 'taverniere-quest-route-neutral') {
      result = taverniereQuestRouteCommand(state, { route: 'neutral' });
    } else if (actionId === 'taverniere-quest-route-yandere') {
      result = taverniereQuestRouteCommand(state, { route: 'yandere' });
    } else if (actionId === 'taverniere-quest-route-espionage') {
      result = taverniereQuestRouteCommand(state, { route: 'espionage', slaveId: payload.slaveId });
    } else {
      throw new Error(`Action de quête inconnue : ${actionId}.`);
    }
    appendLine(state, session, 'narration', result.line);
    touchDialogue(state, session);
    return { line: result.line, incidentTriggered: false };
  }
  if (actionId.startsWith('context:')) {
    const blocked = npcAccessReason(state, session.targetNpcId, 0);
    if (blocked) throw new Error(blocked);
    const action = contextualDialogueActions(state, session.targetNpcId).find(entry => entry.id === actionId);
    if (!action || !action.enabled) throw new Error(action?.disabledReason || 'Action indisponible.');
    const previousView = state.activeView;
    const result = action.execute();
    if (state.activeView !== previousView) closeDialogue(state, session);
    appendLine(state, session, npcNameOf(session.targetNpcId), result.line);
    touchDialogue(state, session);
    return { line: result.line, incidentTriggered: false, ...(result.actionScene ? { actionScene: result.actionScene } : {}) };
  }
  const action = socialActionById(actionId);
  if (action === undefined) {
    throw new Error(`Action sociale inconnue : « ${actionId} ».`);
  }
  if (action.delegate === 'npc-lust-act') {
    const contextReason = npcLustContextReason(state, session.targetNpcId);
    if (contextReason) throw new Error(contextReason);
  }
  // Toute action (hors adieux) revalide la disponibilité : capturée, décédée,
  // en mission, déplacée ou horaires, une PNJ indisponible ne peut plus être jouée.
  if (action.id !== 'end') {
    const blocked = npcAccessReason(state, session.targetNpcId, action.minutes);
    if (blocked) throw new Error(blocked);
  }
  const npcName = npcNameOf(session.targetNpcId);
  const relation = sessionRelation(state, session);
  let line = '';

  if (action.id === 'end') {
    appendLine(state, session, npcName, pickNpcLine(session.targetNpcId, 'farewell', true, voiceRoll(state, session)));
    touchDialogue(state, session);
    if (suspendOpenTurnIn(state, session)) {
      return { line: 'Remise du rapport mise en attente.', incidentTriggered: false };
    }
    closeDialogue(state, session);
    return { line: 'Conversation terminée.', incidentTriggered: false };
  }

  if (action.id === 'apologize') {
    if (relation.hostility <= 0 && relation.suspicion <= 0) {
      throw new Error('Rien à excuser pour le moment.');
    }
    if (attemptsOf(session, action.id) >= 1) {
      throw new Error('Une excuse par jour suffit ; insister neconvainc personne.');
    }
    consumeDayMinutes(state, action.minutes, 0);
    countAttempt(session, action.id);
    const odds = socialOdds({ actionId: action.id, relation, context: contextOf(session), attemptsToday: attemptsOf(session, action.id) - 1 });
    const success = npcRoll(state) < odds.chance;
    applyImpact(state, session, action.id, success);
    line = pickNpcLine(session.targetNpcId, 'apologize', success, voiceRoll(state, session));
    recordInteraction(state, relation, 'conversation', `Excuses : ${success ? 'acceptées' : 'refusées'}.`, () => state.nextId());
    appendLine(state, session, npcName, line);
    if (!success) onFailedAction(state, session, action.publicSuspicion);
    touchDialogue(state, session);
    return { line, incidentTriggered: session.pendingIncident !== null };
  }

  if (action.id === 'greet' || action.id === 'discuss') {
    const reason = npcAccessReason(state, session.targetNpcId, action.minutes);
    if (reason) throw new Error(reason);
    consumeDayMinutes(state, action.minutes, 0);
    countAttempt(session, action.id);
    const odds = socialOdds({ actionId: action.id, relation, context: contextOf(session), attemptsToday: attemptsOf(session, action.id) - 1 });
    const success = npcRoll(state) < odds.chance;
    applyImpact(state, session, action.id, success);
    line = pickNpcLine(session.targetNpcId, action.id, success, voiceRoll(state, session));
    recordInteraction(state, relation, 'conversation', `${action.label} : ${success ? 'réussi' : 'bancal'}.`, () => state.nextId());
    appendLine(state, session, npcName, line);
    if (!success) onFailedAction(state, session, action.publicSuspicion);
    touchDialogue(state, session);
    return { line, incidentTriggered: session.pendingIncident !== null };
  }

  // Actions déléguées aux commandes métier existantes.
  const npcPayload = { npcId: session.targetNpcId } as Record<string, unknown>;
  let success = true;
  let actionScene: DialogueActionOutcome['actionScene'];
  if (action.delegate === 'npc-seduce') {
    const result = npcSeduceCommand(state, npcPayload);
    success = result.success === true;
    line = result.line ?? '';
  } else if (action.delegate === 'npc-seduce-gift') {
    const result = npcSeduceCommand(state, { ...npcPayload, gift: true });
    success = result.success === true;
    line = result.line ?? '';
    recordGift(state, relation, 'cadeau', success ? 'apprécié' : 'regardé avec circonspection', () => state.nextId());
    recordInteraction(state, relation, 'gift', 'Cadeau offert.', () => state.nextId());
  } else if (action.delegate === 'npc-seduce-tete') {
    const result = npcSeduceCommand(state, { ...npcPayload, teteATete: true });
    success = result.success === true;
    line = result.line ?? '';
    if (success && session.contextType !== 'PRIVATE') {
      session.contextType = 'PRIVATE';
      appendLine(state, session, 'narration', 'Vous vous écartez du regard des passants : la conversation devient privée.');
    }
  } else if (action.delegate === 'npc-hypnotize') {
    const result = npcHypnotizeCommand(state, npcPayload);
    success = result.success === true;
    line = result.line ?? '';
    if (success && session.contextType === 'PUBLIC') {
      session.contextType = 'PRIVATE';
      appendLine(state, session, 'narration', 'Sous votre emprise, vous vous éloignez ensemble des regards : la conversation devient privée.');
    }
    recordInteraction(state, relation, 'power', `Hypnose tentée : ${result.line ?? ''}`, () => state.nextId());
  } else if (action.delegate === 'npc-lust-act') {
    consumeDayMinutes(state, action.minutes, 0);
    countAttempt(session, action.id);
    const result = npcLustActCommand(state, { ...npcPayload, act: action.act });
    line = result.line ?? '';
    actionScene = result.actionScene;
    recordInteraction(state, relation, 'power', `Acte LUST : ${action.act ?? 'inconnu'}.`, () => state.nextId());
  } else if (action.delegate === 'npc-service-quest' || action.delegate === 'npc-service-rumor' || action.delegate === 'npc-service-info') {
    const service = action.delegate === 'npc-service-quest' ? 'quest'
      : action.delegate === 'npc-service-rumor' ? 'rumor' : 'sell-information';
    const result = npcServiceCommand(state, { ...npcPayload, service });
    line = pickServiceLine(session.targetNpcId, service, voiceRoll(state, session)) ?? result.line ?? '';
  }

  if (action.delegate === 'npc-seduce') {
    line = pickNpcLine(session.targetNpcId, 'seduce', success, voiceRoll(state, session)) || line;
  } else if (action.delegate === 'npc-seduce-gift') {
    line = pickNpcLine(session.targetNpcId, 'gift', success, voiceRoll(state, session)) || line;
  } else if (action.delegate === 'npc-seduce-tete') {
    line = pickNpcLine(session.targetNpcId, 'privateMeeting', success, voiceRoll(state, session)) || line;
  } else if (action.delegate === 'npc-hypnotize') {
    line = pickNpcLine(session.targetNpcId, 'hypnotize', success, voiceRoll(state, session)) || line;
  }

  applyImpact(state, session, action.id, success);
  appendLine(state, session, npcName, line);
  if (!success) onFailedAction(state, session, action.publicSuspicion);
  touchDialogue(state, session);
  return {
    line,
    incidentTriggered: session.pendingIncident !== null,
    ...(action.delegate === 'npc-hypnotize' && success
      ? { actionScene: { image: '/images/spells/geass.webp', label: 'Geass — emprise mentale', animation: 'geass' as const } }
      : actionScene ? { actionScene } : {}),
  };
}

export function openDialogueSession(state: GameState, targetNpcId: unknown): DialogueSession {
  reconcileTsunadeMarrainePresence(state);
  if (typeof targetNpcId !== 'string' || targetNpcId.length === 0) {
    throw new Error('Choisissez un personnage à rencontrer.');
  }
  const canonicalTargetNpcId = canonicalNpcId(targetNpcId);
  const def = npcDefinitionById(canonicalTargetNpcId);
  if (def === undefined) throw new Error('Personnage inconnu.');
  // Disponibilité validée AVANT toute reprise : une remise en attente ne court-circuite
  // jamais les vérifications (capture, décès, mission, lieu, horaires).
  const location = state.surface.knownNpcs[canonicalTargetNpcId] ?? state.surface.knownNpcs[targetNpcId] ?? null;
  const locationId = location ?? 'helliyard';
  const reason = npcAccessReason(state, canonicalTargetNpcId, 0);
  if (reason) throw new Error(reason);
  if (canonicalTargetNpcId === TURN_IN_NPC_ID) {
    const resumed = resumeTurnIn(state);
    if (resumed !== null) return resumed;
  }
  const questEpilogue = canonicalTargetNpcId === 'tsunade' && state.tsunadeDebt?.status === 'completed' && state.tsunadeDebt.nodeId === 'ch6.epilogue';
  const opening = questEpilogue
    ? state.tsunadeDebt?.decisions.resolution === 'marraine-absent'
      ? TSUNADE_MARRAINE_ABSENCE_EPILOGUE
      : TSUNADE_SCENARIO['ch6.epilogue']!.line
    : pickNpcLine(canonicalTargetNpcId, 'opening', true, ((state.day * 137 + state.clockTick() * 37) % 997) / 997);
  const session = openDialogue(state, canonicalTargetNpcId, locationId, opening);
  session.history[0]!.speaker = def.name;
  return session;
}
