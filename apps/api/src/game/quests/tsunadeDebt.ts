import type { GameState } from '../state/types.js';
import { dungeonDto } from '../dto/dungeon.js';
import { ensureCityState, consumeDayMinutes, pushCityLog } from '../city/state.js';
import { npcDefinitionById } from '../../../../../packages/content/src/index.js';
import { grantTaint } from '../sins/engine.js';
import { runInTransaction } from '../state/rollback.js';
import { setStoryFlag, hasStoryFlag } from '../systems/narrative.js';

/**
 * Quête de dette de Tsunade : quatre voies narratives.
 *
 * - `love`        : tuer la Marraine, libérer le contrat d'âme de Tsunade.
 * - `neutral`     : récupérer la somme, prendre le contrôle ou détruire le cartel.
 * - `betrayal`    : s'allier avec la Marraine, asservir Tsunade, payer le prix.
 * - `domination`  : prendre le cartel, asservir Marraine et Tsunade, devenir
 *                   le Roi du casino et débloquer la quête secrète « Avarice ».
 */

export const TSUNADE_QUEST_FLAGS = {
  started: 'TSUNADE_QUEST_STARTED',
  debtCollected: 'TSUNADE_DEBT_COLLECTED',
  routeLove: 'TSUNADE_ROUTE_LOVE',
  routeNeutral: 'TSUNADE_ROUTE_NEUTRAL',
  routeBetrayal: 'TSUNADE_ROUTE_BETRAYAL',
  routeDomination: 'TSUNADE_ROUTE_DOMINATION',
} as const;

export const TSUNADE_DEBT_AMOUNT = 500n;
export const CASINO_KING_GOLD_BONUS = 1000n;

export type TsunadeQuestRoute = 'love' | 'neutral' | 'betrayal' | 'domination';

export function tsunadeQuestStarted(state: GameState): boolean {
  return hasStoryFlag(state, TSUNADE_QUEST_FLAGS.started);
}

export function tsunadeQuestRoute(state: GameState): TsunadeQuestRoute | null {
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeLove)) return 'love';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeNeutral)) return 'neutral';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeBetrayal)) return 'betrayal';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeDomination)) return 'domination';
  return null;
}

export function tsunadeQuestCompleted(state: GameState): boolean {
  return tsunadeQuestRoute(state) !== null;
}

function requireNpc(name: string): string {
  const id = name === 'tsunade' ? 'tsunade' : 'marraine';
  if (npcDefinitionById(id) === undefined) throw new Error(`PNJ ${name} introuvable.`);
  return id;
}

function killNpc(state: GameState, npcId: string): void {
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character !== undefined) {
    character.status = 'dead';
    character.history.push({
      id: `death-npc-${npcId}-tsunade-quest`,
      day: state.day,
      type: 'death',
      description: 'Killed during the Tsunade debt quest.',
    });
  }
}

function enslaveNpc(state: GameState, npcId: string): void {
  const definition = npcDefinitionById(npcId);
  if (definition === undefined) throw new Error(`PNJ ${npcId} introuvable.`);
  const slaveId = state.nextId();
  const slave = {
    id: slaveId,
    dungeonId: state.dungeon.id,
    roomId: null,
    name: definition.name,
    charm: 55,
    obedience: 70,
    corruption: 40,
    fatigue: 0,
    job: 'idle' as const,
    assignedAt: null,
    stats: {},
    charmed: true,
    originNpcId: npcId,
    bond: 'geass' as const,
    level: 1,
    experience: 0,
    physicalTraits: [],
    kinks: [],
    turnOffs: [],
    skills: {},
  };
  state.dungeon.slaves.set(slaveId, slave);
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character !== undefined) {
    character.status = 'enslaved';
    character.history.push({
      id: `enslave-npc-${npcId}-tsunade-quest`,
      day: state.day,
      type: 'capture',
      description: 'Enslaved through the Tsunade debt quest.',
    });
  }
}

function freeSoulContract(state: GameState, npcId: string): void {
  const character = state.dungeon.characters.get(`npc-${npcId}`);
  if (character !== undefined) {
    character.history.push({
      id: `free-contract-npc-${npcId}-tsunade-quest`,
      day: state.day,
      type: 'release',
      description: 'Soul contract freed through the Tsunade debt quest.',
    });
  }
}

function startQuestUnsafe(state: GameState): { dungeon: unknown; line: string } {
  if (tsunadeQuestStarted(state)) {
    throw new Error('La quête de dette de Tsunade est déjà commencée.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête de dette de Tsunade est déjà terminée.');
  }
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.started);
  ensureCityState(state);
  consumeDayMinutes(state, 30);
  const line = '« Bon. Tu veux savoir combien ? Assieds-toi, ça va prendre un moment… et un verre. » Tsunade t’explique l’ampleur de sa dette : 500 pieces d’or dues au cartel des bas-fonds.';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function collectDebtUnsafe(state: GameState): { dungeon: unknown; line: string; gold: string } {
  if (!tsunadeQuestStarted(state)) {
    throw new Error('Commence d’abord la quête de dette de Tsunade.');
  }
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)) {
    throw new Error('La dette a déjà été recoverée.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête est déjà terminée.');
  }
  if (state.dungeon.gold < TSUNADE_DEBT_AMOUNT) {
    throw new Error(`Il te faut ${TSUNADE_DEBT_AMOUNT} pieces d’or pour payer la dette de Tsunade.`);
  }
  state.services.ledger.apply(state.dungeon, -TSUNADE_DEBT_AMOUNT, `tsunade-debt:${state.day}:${state.clockTick()}`);
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected);
  ensureCityState(state);
  consumeDayMinutes(state, 60);
  const line = `Tu remets ${TSUNADE_DEBT_AMOUNT} pieces d’or au cartel. Tsunade peut enfin respirer.`;
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line, gold: state.dungeon.gold.toString() };
}

function routeLoveUnsafe(state: GameState): { dungeon: unknown; line: string } {
  if (!hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)) {
    throw new Error('Récupère d’abord la somme due avant de choisir une voie.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête est déjà terminée.');
  }
  const marraineId = requireNpc('marraine');
  killNpc(state, marraineId);
  freeSoulContract(state, 'tsunade');
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.routeLove);
  ensureCityState(state);
  consumeDayMinutes(state, 120);
  const line = 'Tu traces les kunoichis et mercenaires de la Marraine, puis tu affrontes la Marraine elle-même dans les bas-fonds. Elle tombe. Le contrat d’âme qui pesait sur Tsunade se brise, et elle est libre.';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function routeNeutralUnsafe(state: GameState, payload: Readonly<Record<string, unknown>>): { dungeon: unknown; line: string } {
  if (!hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)) {
    throw new Error('Récupère d’abord la somme due avant de choisir une voie.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête est déjà terminée.');
  }
  const option = payload.option;
  if (option !== 'takeover' && option !== 'destroy') {
    throw new Error('Choisis : prendre le contrôle du cartel ou le détruire.');
  }
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.routeNeutral);
  ensureCityState(state);
  consumeDayMinutes(state, 180);
  const line = option === 'takeover'
    ? 'Tu prends le contrôle du cartel des bas-fonds. La Marraine se retire, et le contrat d’âme de Tsunade reste en vigueur — mais sa dette est soldée.'
    : 'Tu détruis le cartel des bas-fonds. Les troupes de la Marraine sont dispersées, et Tsunade conserve son contrat d’âme mais n’a plus de dette.';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function routeBetrayalUnsafe(state: GameState): { dungeon: unknown; line: string } {
  if (!hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)) {
    throw new Error('Récupère d’abord la somme due avant de choisir une voie.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête est déjà terminée.');
  }
  const tsunadeId = requireNpc('tsunade');
  enslaveNpc(state, tsunadeId);
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.routeBetrayal);
  // Le prix de la trahison : coherence perdue.
  state.player.soul.coherence = Math.max(0, state.player.soul.coherence - 20);
  ensureCityState(state);
  consumeDayMinutes(state, 120);
  const line = 'Tu t’allies avec la Marraine du cartel. Tsunade, incapable de payer, est asservie sous les dettes. Tu as gagné le cartel… mais tu as dû payer le prix de ta trahison.';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function routeDominationUnsafe(state: GameState): { dungeon: unknown; line: string } {
  if (!hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)) {
    throw new Error('Récupère d’abord la somme due avant de choisir une voie.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête est déjà terminée.');
  }
  const marraineId = requireNpc('marraine');
  const tsunadeId = requireNpc('tsunade');
  enslaveNpc(state, marraineId);
  enslaveNpc(state, tsunadeId);
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.routeDomination);
  // La quête secrète « La voie du péché : avarice » se débloque.
  setStoryFlag(state, 'SIN_QUEST_IV_GREED');
  // Récompense : le casino passe sous ton contrôle.
  state.services.ledger.apply(state.dungeon, CASINO_KING_GOLD_BONUS, `casino-king:${state.day}`);
  // Souillure d'avarice.
  grantTaint(state, 'greed', 30, `tsunade-domination:${state.day}`);
  ensureCityState(state);
  consumeDayMinutes(state, 240);
  const line = 'Tu prends le contrôle du cartel, asservis la Marraine et Tsunade, et deviens le Roi du casino. Une nouvelle quête secrète s’ouvre : « La voie du péché : avarice ».';
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

export function tsunadeQuestStartCommand(state: GameState) {
  return runInTransaction(state, () => startQuestUnsafe(state));
}

export function tsunadeQuestCollectDebtCommand(state: GameState) {
  return runInTransaction(state, () => collectDebtUnsafe(state));
}

export function tsunadeQuestRouteCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const route = payload.route;
    if (route === 'love') return routeLoveUnsafe(state);
    if (route === 'neutral') return routeNeutralUnsafe(state, payload);
    if (route === 'betrayal') return routeBetrayalUnsafe(state);
    if (route === 'domination') return routeDominationUnsafe(state);
    throw new Error(`Voie de quête inconnue : ${String(route)}.`);
  });
}

/** DTO de statut de la quête pour l’interface. */
export function tsunadeQuestDto(state: GameState) {
  return {
    started: tsunadeQuestStarted(state),
    debtCollected: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected),
    completed: tsunadeQuestCompleted(state),
    route: tsunadeQuestRoute(state),
    debtAmount: TSUNADE_DEBT_AMOUNT.toString(),
    routes: {
      love: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeLove),
      neutral: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeNeutral),
      betrayal: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeBetrayal),
      domination: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeDomination),
    },
  };
}
