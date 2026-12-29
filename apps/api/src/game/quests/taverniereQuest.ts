import type { GameState } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { dungeonDto } from '../dto/dungeon.js';
import { ensureCityState, consumeDayMinutes, pushCityLog } from '../city/state.js';
import { applyCityEffects } from '../city/lifecycle.js';
import { buildNpcChain, commitNpcChain, npcActionQuote } from '../npc/chain.js';
import { npcBreakCommand } from '../commands/npc.js';
import { setAllegiance } from '../../../../../packages/lust/src/bond.js';
import { applyRelationDelta, ensureRelation, recordInteraction } from '../relations/engine.js';
import { runInTransaction } from '../state/rollback.js';
import { setStoryFlag, hasStoryFlag } from '../systems/narrative.js';
import { choose } from '../narrative/engine.js';
import { setVariable } from '../narrative/state.js';
import { currentNarrativeMinute, withNarrativeRuntime } from '../narrative/runtime.js';
import { processDeadlines } from '../narrative/scheduler.js';
import {
  getTaverniereNarrativeInstance,
  syncTaverniereNarrativeFromFlags,
} from './taverniereNarrativeState.js';
import {
  registerTaverniereNarrativeAdapter,
  type TaverniereRoute,
} from './taverniereNarrativeAdapter.js';

export const TAVERNIERE_QUEST_FLAGS = {
  started: 'TAVERNIERE_QUEST_STARTED',
  coupleBroken: 'TAVERNIERE_COUPLE_BROKEN',
  routeLove: 'TAVERNIERE_ROUTE_LOVE',
  routeNeutral: 'TAVERNIERE_ROUTE_NEUTRAL',
  routeYandere: 'TAVERNIERE_ROUTE_YANDERE',
  routeEspionage: 'TAVERNIERE_ROUTE_ESPIONAGE',
  joranKnights: 'JORAN_JOINS_KNIGHTS',
  joranHostile: 'JORAN_HOSTILE',
  knightContact: 'KNIGHT_CONTACT_OLIVIER',
  soulAbsorbed: 'TAVERNIERE_JORAN_SOUL_ABSORBED',
} as const;

export const TAVERNIERE_SEDUCTION_REQUIRED = 75;
export const TAVERNIERE_YANDERE_SOUL_COHERENCE = 15;

export type TaverniereQuestRoute = 'love' | 'neutral' | 'yandere' | 'espionage';

const ROUTE_FLAGS: Readonly<Record<TaverniereQuestRoute, string>> = {
  love: TAVERNIERE_QUEST_FLAGS.routeLove,
  neutral: TAVERNIERE_QUEST_FLAGS.routeNeutral,
  yandere: TAVERNIERE_QUEST_FLAGS.routeYandere,
  espionage: TAVERNIERE_QUEST_FLAGS.routeEspionage,
};

export function taverniereQuestStarted(state: GameState): boolean {
  return hasStoryFlag(state, TAVERNIERE_QUEST_FLAGS.started);
}

export function taverniereQuestRoute(state: GameState): TaverniereQuestRoute | null {
  const routes: readonly TaverniereQuestRoute[] = ['love', 'neutral', 'yandere', 'espionage'];
  return routes.find((route) => hasStoryFlag(state, ROUTE_FLAGS[route])) ?? null;
}

export function taverniereQuestCompleted(state: GameState): boolean {
  return taverniereQuestRoute(state) !== null;
}

function ensureMarriageBond(chain: ReturnType<typeof buildNpcChain>): void {
  const bond = chain.state('taverniere');
  if (bond.brokenAtDay !== null || bond.holderId !== null || chain.deadIds.includes('joran')) return;
  if (bond.allegiance !== 'contested' && bond.allegiance !== 'holder') return;
  bond.holderId = 'joran';
  if (bond.allegiance === 'contested') setAllegiance(bond, 'holder');
}

function assertRouteReady(state: GameState, chain: ReturnType<typeof buildNpcChain>, route: TaverniereQuestRoute): void {
  if (!taverniereQuestStarted(state)) throw new Error('Commence d’abord la quête de la Tavernière.');
  if (taverniereQuestCompleted(state)) throw new Error('La quête de la Tavernière est déjà terminée.');
  if (!chain.settings.ntrEnabled) throw new Error('Le vol de PNJ est désactivé : la séduction est indisponible.');
  if (chain.dto('taverniere').dead) throw new Error('La Tavernière est morte.');
  const bond = chain.state('taverniere');
  if (bond.brokenAtDay !== null) throw new Error('La Tavernière a déjà vécu une rupture.');
  if (bond.holderId !== 'joran') throw new Error('Le mariage de La Tavernière et Joran n’est plus actif.');
  if (chain.deadIds.includes('joran')) throw new Error('Joran est mort.');
  const required = route === 'yandere' ? 100 : TAVERNIERE_SEDUCTION_REQUIRED;
  if (bond.attachment < required) {
    throw new Error(route === 'yandere'
      ? 'La voie yandere exige 100 d’attachement et 100 de convoitise.'
      : `Séduis La Tavernière jusqu’à ${TAVERNIERE_SEDUCTION_REQUIRED} d’attachement.`);
  }
  if (route === 'yandere' && bond.convoitise < 100) {
    throw new Error('La voie yandere exige 100 d’attachement et 100 de convoitise.');
  }
}

export function taverniereRouteBlockReason(state: GameState, route: TaverniereRoute): string | null {
  if (!taverniereQuestStarted(state)) return 'Commence d’abord la quête de la Tavernière.';
  if (taverniereQuestCompleted(state)) return 'La quête de la Tavernière est déjà terminée.';
  const chain = buildNpcChain(state);
  const bond = chain.state('taverniere');
  const npc = chain.dto('taverniere');
  const seduced = bond.attachment >= TAVERNIERE_SEDUCTION_REQUIRED;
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
  if (unavailable) return unavailable;
  if (route === 'yandere') {
    if (bond.attachment < 100 || bond.convoitise < 100) return 'Exige 100 d’attachement et 100 de convoitise.';
    const reason = npcActionQuote(state, 'break')?.reason;
    if (reason) return reason;
  }
  if (route === 'espionage' && state.dungeon.slaves.size === 0) {
    return 'La voie espionnage exige au moins une esclave.';
  }
  return null;
}

function addHistory(state: GameState, npcId: string, type: 'recruit' | 'betrayal' | 'marriage', description: string): void {
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character === undefined) return;
  character.history.push({ id: state.nextId(), day: state.day, type, description });
}

function sendJoranToKnights(state: GameState, chain: ReturnType<typeof buildNpcChain>, description: string): void {
  const bond = chain.state('taverniere');
  bond.holderId = null;
  setAllegiance(bond, 'hero');
  state.surface.knownNpcs.joran = 'city-gate';
  const character = state.dungeon.characters.get('npc-joran');
  if (character !== undefined) {
    character.status = 'employed';
    character.factionId = 'helmet-gray';
    character.affiliations = [...new Set([...character.affiliations, 'helmet-gray'])];
    character.beliefs.factions = { ...character.beliefs.factions, 'helmet-gray': 'loyal' };
  }
  addHistory(state, 'joran', 'recruit', description);
  addHistory(state, 'taverniere', 'marriage', 'Joran a quitté le couple pour rejoindre la chevalerie.');
}

function selectSlave(state: GameState, rawId: unknown): Slave {
  const slaves = [...state.dungeon.slaves.values()];
  if (slaves.length === 0) throw new Error('La voie espionnage exige au moins une esclave.');
  if (rawId !== undefined) {
    if (typeof rawId !== 'string') throw new Error('Identifiant d’esclave invalide.');
    const selected = slaves.find((slave) => slave.id === rawId);
    if (selected === undefined) throw new Error('Cette esclave ne fait pas partie de ton domaine.');
    return selected;
  }
  return [...slaves].sort((a, b) => b.charm - a.charm || a.id.localeCompare(b.id))[0]!;
}

function questRelation(state: GameState, targetId: string, description: string): void {
  const relation = ensureRelation(state, 'you', targetId);
  recordInteraction(state, relation, 'quest', description, () => state.nextId());
}

function finishRoute(
  state: GameState,
  chain: ReturnType<typeof buildNpcChain>,
  route: Exclude<TaverniereQuestRoute, 'yandere'>,
  line: string,
  minutes: number,
): { dungeon: ReturnType<typeof dungeonDto>; line: string; route: TaverniereQuestRoute } {
  setStoryFlag(state, ROUTE_FLAGS[route]);
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.coupleBroken);
  consumeDayMinutes(state, minutes);
  commitNpcChain(state, chain);
  pushCityLog(ensureCityState(state), state.day, 'quest', line, () => state.nextId());
  return { dungeon: dungeonDto(state), line, route };
}

function startQuestUnsafe(state: GameState): { dungeon: ReturnType<typeof dungeonDto>; line: string } {
  if (taverniereQuestStarted(state)) throw new Error('La quête de la Tavernière est déjà commencée.');
  if (taverniereQuestCompleted(state)) throw new Error('La quête de la Tavernière est déjà terminée.');
  const chain = buildNpcChain(state);
  ensureMarriageBond(chain);
  commitNpcChain(state, chain);
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.started);
  ensureCityState(state);
  consumeDayMinutes(state, 30);
  const line = 'La Tavernière t’explique que Joran, son mari, l’aide à gérer la taverne. Elle avoue que leur mariage ne la satisfait plus.';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function loveRouteUnsafe(state: GameState): { dungeon: ReturnType<typeof dungeonDto>; line: string; route: TaverniereQuestRoute } {
  const chain = buildNpcChain(state);
  ensureMarriageBond(chain);
  assertRouteReady(state, chain, 'love');
  sendJoranToKnights(state, chain, 'Joran a quitté La Tavernière pour rejoindre la chevalerie sur tes conseils.');
  applyRelationDelta(state, 'you', 'npc-taverniere', { dimension: 'affinity', delta: 20, reason: 'voie amour de la quête de la Tavernière' });
  questRelation(state, 'npc-taverniere', 'Tu as séduit La Tavernière et convaincu Joran de rejoindre la chevalerie.');
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.joranKnights);
  const line = 'Tu séduis La Tavernière et encourages Joran à quitter son foyer pour la chevalerie. Il part à la Porte du Heaume Gris, et elle reste libre avec toi.';
  return finishRoute(state, chain, 'love', line, 120);
}

function neutralRouteUnsafe(state: GameState): { dungeon: ReturnType<typeof dungeonDto>; line: string; route: TaverniereQuestRoute } {
  const chain = buildNpcChain(state);
  ensureMarriageBond(chain);
  assertRouteReady(state, chain, 'neutral');
  const bond = chain.state('taverniere');
  bond.holderId = null;
  setAllegiance(bond, 'contested');
  state.surface.knownNpcs.joran = 'city-streets';
  const character = state.dungeon.characters.get('npc-joran');
  if (character !== undefined) {
    character.status = 'free';
    character.beliefs.player = 'hostile';
  }
  addHistory(state, 'joran', 'betrayal', 'Joran est devenu ton ennemi après la rupture du couple.');
  addHistory(state, 'taverniere', 'betrayal', 'Tu as brisé son couple sans le tuer.');
  applyRelationDelta(state, 'you', 'npc-joran', { dimension: 'hostility', delta: 100, reason: 'voie neutre de la quête de la Tavernière' });
  applyRelationDelta(state, 'you', 'npc-joran', { dimension: 'suspicion', delta: 50, reason: 'voie neutrale de la quête de la Tavernière' });
  applyCityEffects(state, ensureCityState(state), [
    { type: 'relationshipStatus', characterId: 'npc-joran', status: 'hostile' },
    { type: 'relationship', characterId: 'npc-joran', stat: 'suspicion', delta: 100 },
  ], 'quest:taverniere-neutral');
  questRelation(state, 'npc-joran', 'Joran veut t’enfermer ou te tuer après la rupture.');
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.joranHostile);
  const line = 'Tu séduis La Tavernière et brises le couple. Joran devient ton ennemi juré : il veut t’enfermer ou te tuer.';
  return finishRoute(state, chain, 'neutral', line, 120);
}

function yandereRouteUnsafe(state: GameState): { dungeon: ReturnType<typeof dungeonDto>; line: string; route: TaverniereQuestRoute; success: boolean } {
  const chain = buildNpcChain(state);
  ensureMarriageBond(chain);
  assertRouteReady(state, chain, 'yandere');
  commitNpcChain(state, chain);
  ensureCityState(state);
  consumeDayMinutes(state, 120);
  const result = npcBreakCommand(state, { npcId: 'taverniere', outcome: 'kill' });
  if (!result.success) return { dungeon: result.dungeon, line: result.line, route: 'yandere', success: false };
  state.player.soul.coherence = Math.min(100, state.player.soul.coherence + TAVERNIERE_YANDERE_SOUL_COHERENCE);
  setStoryFlag(state, ROUTE_FLAGS.yandere);
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.coupleBroken);
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.soulAbsorbed);
  addHistory(state, 'taverniere', 'betrayal', 'La Tavernière a tué Joran et absorbé son âme.');
  applyRelationDelta(state, 'you', 'npc-taverniere', { dimension: 'affinity', delta: 20, reason: 'voie yandere de la quête de la Tavernière' });
  questRelation(state, 'npc-taverniere', 'La Tavernière a tué Joran et absorbé son âme.');
  const line = `${result.line} N’ayant jamais été satisfaite de Joran, La Tavernière le tue et absorbe son âme : +${TAVERNIERE_YANDERE_SOUL_COHERENCE} de cohérence.`;
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  return { dungeon: dungeonDto(state), line, route: 'yandere', success: true };
}

function espionageRouteUnsafe(state: GameState, payload: Readonly<Record<string, unknown>>): {
  dungeon: ReturnType<typeof dungeonDto>;
  line: string;
  route: TaverniereQuestRoute;
  slaveId: string;
  clues: number;
  contact: string;
} {
  const chain = buildNpcChain(state);
  ensureMarriageBond(chain);
  assertRouteReady(state, chain, 'espionage');
  const slave = selectSlave(state, payload.slaveId);
  sendJoranToKnights(state, chain, `${slave.name} a séduit Joran et l’a encouragé à rejoindre la chevalerie.`);
  const joranBond = chain.state('joran');
  joranBond.attachment = Math.min(100, joranBond.attachment + 50);
  state.storyClues += 2;
  state.surface.knownNpcs.olivier = 'city-gate';
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.joranKnights);
  setStoryFlag(state, TAVERNIERE_QUEST_FLAGS.knightContact);
  applyRelationDelta(state, 'you', 'npc-taverniere', { dimension: 'affinity', delta: 15, reason: 'voie espionnage de la quête de la Tavernière' });
  applyRelationDelta(state, 'you', 'npc-olivier', { dimension: 'affinity', delta: 20, reason: 'contact chevalier obtenu par Joran' });
  questRelation(state, 'npc-olivier', 'Joran t’a présenté Olivier comme contact dans la chevalerie.');
  const line = `${slave.name} séduit Joran et le pousse à rejoindre la chevalerie. Il te transmet deux renseignements et te présente Olivier, contact parmi les chevaliers du royaume.`;
  const result = finishRoute(state, chain, 'espionage', line, 180);
  return { ...result, slaveId: slave.id, clues: 2, contact: 'olivier' };
}

export function applyTaverniereRouteUnsafe(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const route = payload.route;
  if (route === 'love') return loveRouteUnsafe(state);
  if (route === 'neutral') return neutralRouteUnsafe(state);
  if (route === 'yandere') return yandereRouteUnsafe(state);
  if (route === 'espionage') return espionageRouteUnsafe(state, payload);
  throw new Error(`Voie de quête inconnue : ${String(route)}.`);
}

function registerTaverniereBusiness(): void {
  registerTaverniereNarrativeAdapter({
    blockReason: taverniereRouteBlockReason,
    applyRoute: applyTaverniereRouteUnsafe,
  });
}

export function taverniereQuestStartCommand(state: GameState) {
  return runInTransaction(state, () => withNarrativeRuntime(state, () => {
    registerTaverniereBusiness();
    const result = startQuestUnsafe(state);
    syncTaverniereNarrativeFromFlags(state);
    return result;
  }));
}

export function taverniereQuestRouteCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => withNarrativeRuntime(state, () => {
    registerTaverniereBusiness();
    const route = payload.route;
    if (route !== 'love' && route !== 'neutral' && route !== 'yandere' && route !== 'espionage') {
      throw new Error(`Voie de quête inconnue : ${String(route)}.`);
    }
    const blocked = taverniereRouteBlockReason(state, route);
    if (blocked) throw new Error(blocked);
    const instance = getTaverniereNarrativeInstance(state);
    if (instance === null) throw new Error('Commence d’abord la quête de la Tavernière.');
    if (typeof payload.slaveId === 'string') setVariable(instance.id, 'requestedSlaveId', payload.slaveId);
    const result = choose({
      instanceId: instance.id,
      revision: instance.revision,
      choiceId: route,
      minute: currentNarrativeMinute(state),
    });
    processDeadlines(currentNarrativeMinute(state));
    state.dungeon.version += 1;
    const raw = result.instance.variables.lastResult;
    const businessResult = typeof raw === 'string' ? JSON.parse(raw) as Record<string, unknown> : {};
    return { dungeon: dungeonDto(state), ...businessResult } as ReturnType<typeof applyTaverniereRouteUnsafe>;
  }));
}

export function taverniereQuestDto(state: GameState) {
  return {
    started: taverniereQuestStarted(state),
    completed: taverniereQuestCompleted(state),
    route: taverniereQuestRoute(state),
    coupleBroken: hasStoryFlag(state, TAVERNIERE_QUEST_FLAGS.coupleBroken),
    joranHostile: hasStoryFlag(state, TAVERNIERE_QUEST_FLAGS.joranHostile),
    knightContact: hasStoryFlag(state, TAVERNIERE_QUEST_FLAGS.knightContact),
    soulAbsorbed: hasStoryFlag(state, TAVERNIERE_QUEST_FLAGS.soulAbsorbed),
    seductionRequired: TAVERNIERE_SEDUCTION_REQUIRED,
  };
}

registerTaverniereBusiness();

