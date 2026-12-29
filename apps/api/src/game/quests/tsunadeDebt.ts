import type { GameState } from '../state/types.js';
import { dungeonDto } from '../dto/dungeon.js';
import { ensureCityState, consumeDayMinutes, pushCityLog } from '../city/state.js';
import { runInTransaction } from '../state/rollback.js';
import { setStoryFlag, hasStoryFlag } from '../systems/narrative.js';
import { newTsunadeDebtState, type TsunadeDebtState } from './tsunadeDebtState.js';
import { TSUNADE_SCENARIO, type TsunadeChoiceDefinition } from './tsunadeDebtScenario.js';
import { SIN_QUEST_IV_PG_REWARD } from '../../../../../packages/content/src/sins.js';
import { grantProgressionReward } from '../progression/rewards.js';
import { applyRelationDelta, getRelation } from '../relations/engine.js';
import { startUrbanBattle } from '../urban/combat.js';
import { npcAccessReason } from '../world/navigation.js';
import { minutesRemainingBeforeNight } from '../world/rules.js';
import { reconcileTsunadeMarrainePresence } from './tsunadeDebtBattle.js';
import { choose } from '../narrative/engine.js';
import { currentNarrativeMinute, withNarrativeRuntime } from '../narrative/runtime.js';
import {
  getTsunadeNarrativeInstance,
  syncTsunadeNarrativeFromQuest,
} from './tsunadeNarrativeState.js';
import { registerTsunadeNarrativeAdapter } from './tsunadeNarrativeAdapter.js';
import { processDeadlines } from '../narrative/scheduler.js';
import {
  foldBlackjack,
  foldDice,
  hitBlackjack,
  rollDice,
  startCasinoActivity,
  standBlackjack,
} from '../activities/casino.js';

/**
 * Exécution métier du scénario Tsunade. Les quatre orientations sont dérivées
 * des décisions persistées ; elles ne sont jamais proposées comme un menu.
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
export type TsunadeQuestRoute = 'love' | 'neutral' | 'betrayal' | 'domination';

export function tsunadeQuestStarted(state: GameState): boolean {
  return state.tsunadeDebt !== null && state.tsunadeDebt !== undefined || hasStoryFlag(state, TSUNADE_QUEST_FLAGS.started);
}

export function tsunadeQuestRoute(state: GameState): TsunadeQuestRoute | null {
  if (state.tsunadeDebt?.route) return state.tsunadeDebt.route;
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeLove)) return 'love';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeNeutral)) return 'neutral';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeBetrayal)) return 'betrayal';
  if (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeDomination)) return 'domination';
  return null;
}

export function tsunadeQuestCompleted(state: GameState): boolean {
  if (state.tsunadeDebt?.decisions.secretQuest === 'active') return false;
  return state.tsunadeDebt?.status === 'completed' || tsunadeQuestRoute(state) !== null;
}

export function tsunadeExpectedNpc(nodeId: string): 'tsunade' | 'marraine' {
  const node = TSUNADE_SCENARIO[nodeId];
  return node && (node.chapter === 4 || node.chapter === 5 || nodeId.startsWith('ch6.greed')) ? 'marraine' : 'tsunade';
}

function startQuestUnsafe(state: GameState): { dungeon: unknown; line: string } {
  if (state.surface.position !== 'city' || state.dialogue?.status !== 'ACTIVE' || state.dialogue.targetNpcId !== 'tsunade' || state.dialogue.locationId !== 'tavern') {
    throw new Error('Cette conversation doit commencer auprès de Tsunade, à la taverne de la ville.');
  }
  if (tsunadeQuestStarted(state)) {
    throw new Error('La quête de dette de Tsunade est déjà commencée.');
  }
  if (tsunadeQuestCompleted(state)) {
    throw new Error('La quête de dette de Tsunade est déjà terminée.');
  }
  setStoryFlag(state, TSUNADE_QUEST_FLAGS.started);
  ensureCityState(state);
  state.tsunadeDebt = newTsunadeDebtState();
  const line = TSUNADE_SCENARIO['ch1.tavern']!.line;
  pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), line };
}

function startCasinoRound(state: GameState, quest: TsunadeDebtState, game: 'blackjack' | 'dice'): void {
  if (quest.tokens < 2) throw new Error('Il te faut deux jetons de la maison. Tu peux observer ou quitter la table.');
  if (quest.casinoRound?.turn === 'player' || quest.casinoRound?.turn === 'dealer') throw new Error('Une partie est déjà en cours.');
  const seed = (state.city.rngSeed + Math.imul(state.day, 7919) + Math.imul(state.city.rngCounter, 104_729) + 0x2a3b4c5d) >>> 0;
  state.city.rngCounter += 1;
  const result = startCasinoActivity(game, seed, quest.tokens);
  quest.tokens = result.tokens;
  quest.casinoRound = result.state;
}

function finishBlackjack(quest: TsunadeDebtState, round: NonNullable<TsunadeDebtState['casinoRound']>): string {
  const result = standBlackjack(round);
  quest.tokens += result.tokensDelta ?? 0;
  return result.line;
}

function hasFinancialProof(quest: TsunadeDebtState): boolean {
  return quest.clues.includes('ledger-proof') || quest.clues.includes('debt-ledger') ||
    quest.clues.includes('contract-copy') || quest.decisions.spiedOnCartel === true;
}

function hasDismantleProof(quest: TsunadeDebtState): boolean {
  return quest.clues.includes('ledger-proof') ||
    (quest.clues.includes('contract-copy') && ['debt-ledger', 'dealer-method', 'staff-testimony'].some(clue => quest.clues.includes(clue)));
}

function hasMarraineAlliance(quest: TsunadeDebtState): boolean {
  return quest.decisions.casinoMetContact === true || quest.decisions.usedUnderworldContact === true ||
    quest.decisions.soughtPoliticalSupport === true || quest.decisions.staffAlliance === true;
}

export function tsunadeChoiceBlockReason(state: GameState, quest: TsunadeDebtState, choice: TsunadeChoiceDefinition): string | null {
  if (choice.next === 'ch2.reveal' && quest.clues.length < 2) return 'Il te faut encore recouper au moins deux indices avant de confronter Tsunade.';
  if ((choice.id === 'tsunade.c3.blackjack' || choice.id === 'tsunade.c3.dice') && quest.tokens < 2) return 'Il te faut deux jetons de la maison. Tu peux observer ou quitter la table.';
  if (choice.id === 'tsunade.c5.support') {
    const trust = getRelation(state, 'you', 'npc-tsunade')?.trust ?? 0;
    const guaranteed = quest.decisions.askedForContract === true || quest.decisions.offeredNegotiation === true ||
      quest.decisions.keptPromise === true || quest.decisions.negotiationOffered === true ||
      quest.clues.includes('soul-contract') || trust >= 10;
    if (!guaranteed) return 'Obtiens d’abord une garantie : contrat, promesse ou confiance de Tsunade.';
  }
  if (choice.id === 'tsunade.c5.retake') {
    if (state.dungeon.gold < TSUNADE_DEBT_AMOUNT) return 'Il faut 500 or disponibles pour garantir la reprise des comptes.';
    if (!hasFinancialProof(quest)) return 'Les comptes doivent être prouvés avant une reprise politique.';
  }
  if (choice.id === 'tsunade.c5.dismantle' && !hasDismantleProof(quest)) {
    return 'Réunis le registre et un indice corroborant avant de démanteler le cartel.';
  }
  if (choice.id === 'tsunade.c5.ally') {
    if (quest.decisions.rejectedOffer === true) return 'Tu as refusé l’offre de Kuroba ; cette alliance est close.';
    if (!hasMarraineAlliance(quest)) return 'Un contact ou une alliance avec Kuroba est nécessaire.';
  }
  if (choice.id === 'tsunade.c5.control-casino') {
    const verified = quest.decisions.spiedOnCartel === true || quest.decisions.staffAlliance === true;
    if (!verified || quest.decisions.casinoBypassed === true || quest.decisions.casinoChoice === undefined) {
      return 'Tu dois avoir fréquenté la salle et vérifié ses comptes avant de la reprendre.';
    }
    if (quest.decisions.casinoResult !== 'win') return 'Une victoire au casino est nécessaire pour prendre le contrôle de la salle.';
  }
  const expectedNpc = tsunadeExpectedNpc(quest.nodeId);
  return npcAccessReason(state, expectedNpc, choice.minutes) ?? null;
}

export function applyTsunadeChoiceUnsafe(state: GameState, payload: Readonly<Record<string, unknown>>) {
    reconcileTsunadeMarrainePresence(state);
    const quest = state.tsunadeDebt;
    if (!quest || quest.status !== 'active') throw new Error('Aucune étape active de la quête de Tsunade.');
    const choiceId = typeof payload.choiceId === 'string' ? payload.choiceId : '';
    const expectedNodeId = typeof payload.nodeId === 'string' ? payload.nodeId : '';
    if (expectedNodeId !== quest.nodeId) throw new Error('Cette décision ne correspond plus au checkpoint courant.');
    const node = TSUNADE_SCENARIO[quest.nodeId];
    const choice = node?.choices.find(entry => entry.id === choiceId);
    if (!node || !choice) throw new Error('Ce choix est indisponible dans cette scène.');
    const expectedNpc = tsunadeExpectedNpc(quest.nodeId);
    if (state.surface.position !== 'city' || state.dialogue?.status !== 'ACTIVE' || state.dialogue.targetNpcId !== expectedNpc) {
      throw new Error('Cette décision ne peut être prise que dans la conversation prévue, en ville.');
    }
    const blocked = tsunadeChoiceBlockReason(state, quest, choice);
    if (blocked) throw new Error(blocked);
    ensureCityState(state);
    if (choice.minutes > 0) consumeDayMinutes(state, choice.minutes);
    if (choice.clue && !quest.clues.includes(choice.clue)) quest.clues.push(choice.clue);
    if (choice.decision) quest.decisions[choice.decision[0]] = choice.decision[1];
    quest.history.push(choice.id);
    let line = TSUNADE_SCENARIO[choice.next]?.line ?? 'La scène se termine. Tu peux reprendre cette histoire depuis le journal.';
    if (choice.next === 'ch4.reveal') {
      const casinoResult = quest.decisions.casinoResult;
      line += casinoResult === 'win'
        ? ' Kuroba a déjà entendu parler de ta victoire à la table ; son sourire ne bouge pas.'
        : casinoResult === 'loss'
          ? ' Elle sait que tu as perdu des jetons, mais les registres l’intéressent davantage que ta mise.'
          : quest.decisions.refusedCasino === true
            ? ' Tu es venu sans jouer ; Kuroba remarque que tu as gardé tes jetons.' : '';
      if (quest.clues.includes('contract-copy')) line += ' La copie du contrat est posée entre vous.';
    }
    if (choice.next === 'ch4.negotiation') {
      const trust = getRelation(state, 'you', 'npc-tsunade')?.trust ?? 0;
      if (trust >= 10) line += ' Tsunade t’a confié le contrat ; Kuroba ne peut pas prétendre que tu ignores ce qui a été signé.';
      if (quest.clues.includes('ledger-proof')) line += ' Les chiffres vérifiés par les Ombres donnent du poids à ta demande.';
      if (quest.decisions.casinoResult === 'win') line += ' Ton gain à la table n’efface pas le compte, mais il a attiré son attention.';
    }
    if (choice.next === 'ch5.confrontation') {
      const guarantees: string[] = [];
      if (quest.clues.includes('ledger-proof')) guarantees.push('Les Ombres ont authentifié les comptes.');
      if (quest.clues.includes('contract-copy')) guarantees.push('La copie du contrat sert de garantie.');
      if (quest.decisions.staffAlliance === true) guarantees.push('La serveuse t’a offert son appui.');
      if (quest.decisions.soughtPoliticalSupport === true) guarantees.push('Les factions de la ville ont accepté d’arbitrer.');
      if (guarantees.length > 0) line += ` ${guarantees.join(' ')}`;
      const casinoResult = quest.decisions.casinoResult;
      if (casinoResult === 'win') line += ' Ta victoire à la table a ouvert la voie du contrôle économique.';
      if (casinoResult === 'loss' || casinoResult === 'abandoned') line += ' Ta perte à la table ferme cette voie, mais les preuves restent exploitables.';
      if (quest.decisions.refusedCasino === true) line += ' Ton refus de miser a préservé tes jetons et tes options d’enquête.';
    }

    if (choice.id === 'tsunade.c3.blackjack' || choice.id === 'tsunade.c3.dice') {
      startCasinoRound(state, quest, choice.id.endsWith('blackjack') ? 'blackjack' : 'dice');
      quest.nodeId = choice.next;
    } else if (choice.id === 'tsunade.c3.hit') {
      const round = quest.casinoRound;
      if (!round) throw new Error('Aucune main de vingt-et-un active.');
      const outcome = hitBlackjack(round);
      line = outcome.line;
      if (outcome.finished) {
        quest.decisions.casinoResult = outcome.result ?? 'loss';
        quest.nodeId = 'ch3.casino-result';
      } else {
        quest.nodeId = 'ch3.blackjack';
      }
    } else if (choice.id === 'tsunade.c3.stand') {
      const round = quest.casinoRound;
      if (!round || round.game !== 'blackjack' || round.turn !== 'player') throw new Error('Aucune main de vingt-et-un active.');
      line = finishBlackjack(quest, round);
      quest.decisions.casinoResult = round.result ?? 'unknown';
      quest.nodeId = choice.next;
    } else if (choice.id === 'tsunade.c3.fold') {
      const round = quest.casinoRound;
      if (!round) throw new Error('Aucune main de vingt-et-un active.');
      const outcome = foldBlackjack(round);
      quest.decisions.casinoResult = 'abandoned';
      quest.nodeId = choice.next;
      line = outcome.line;
    } else if (choice.id === 'tsunade.c3.dice-even' || choice.id === 'tsunade.c3.dice-odd') {
      const round = quest.casinoRound;
      if (!round) throw new Error('Aucun pari de dés à résoudre.');
      const outcome = rollDice(round, choice.id.endsWith('even') ? 'even' : 'odd');
      quest.tokens += outcome.tokensDelta ?? 0;
      quest.decisions.casinoResult = outcome.result ?? 'loss';
      line = outcome.line;
      quest.nodeId = choice.next;
    } else if (choice.id === 'tsunade.c3.dice-fold') {
      const round = quest.casinoRound;
      if (!round) throw new Error('Aucun pari à retirer.');
      const outcome = foldDice(round);
      quest.tokens += outcome.tokensDelta ?? 0;
      quest.decisions.casinoResult = 'refused';
      line = outcome.line;
      quest.nodeId = choice.next;
    } else if (choice.id === 'tsunade.c5.face-marraine') {
      quest.status = 'waiting';
      quest.nodeId = choice.next;
      startUrbanBattle(state, 'marraine', 'quest', { preserveDialogue: true });
      line = 'La discussion s’interrompt. Kuroba répond à ton défi ; le combat se joue avec les règles ordinaires du combat urbain.';
    } else {
      quest.nodeId = choice.next;
    }

    const next = TSUNADE_SCENARIO[quest.nodeId];
    if (next) {
      quest.chapter = next.chapter;
      quest.checkpoint = { chapter: next.chapter, nodeId: next.id };
    }
    if (choice.id === 'tsunade.c5.control-casino') {
      quest.status = 'active';
      quest.route = 'domination';
      quest.neutralOutcome = null;
      quest.decisions.secretQuest = 'active';
      setStoryFlag(state, TSUNADE_QUEST_FLAGS.routeDomination);
      setStoryFlag(state, 'SIN_QUEST_IV_GREED_STARTED');
      applyEndingConsequences(state, quest);
      line += ' La quête secrète La voie du péché : avarice commence.';
    } else if (choice.next === 'ch6.epilogue') {
      const secretQuest = quest.decisions.secretQuest === 'active';
      if (secretQuest) {
        quest.decisions.secretQuest = 'completed';
        if (quest.decisions.greedCrown === true) {
          setStoryFlag(state, 'SIN_QUEST_IV_GREED');
          const reward = grantProgressionReward(state, {
            id: 'sin-quest-iv-greed', sourceId: 'tsunade-greed-crown', sourceType: 'quête',
            budgetId: 'sins.reserved', generalPoints: SIN_QUEST_IV_PG_REWARD, specializationPoints: 0,
          });
          if (!reward.granted) line += ' La récompense de progression reste en attente.';
          line += ' La voie du péché : avarice est couronnée.';
        } else {
          setStoryFlag(state, 'SIN_QUEST_IV_GREED_REFUSED');
          line += ' La voie du péché : avarice est refermée.';
        }
      }
      quest.status = 'completed';
      const resolution = quest.decisions.resolution;
      quest.route = resolution === 'support' ? 'love' : resolution === 'betrayal' ? 'betrayal'
        : resolution === 'domination' ? 'domination' : 'neutral';
      quest.neutralOutcome = resolution === 'dismantle' ? 'dismantle' : resolution === 'takeover' ? 'takeover' : null;
      setStoryFlag(state, quest.route === 'love' ? TSUNADE_QUEST_FLAGS.routeLove
        : quest.route === 'betrayal' ? TSUNADE_QUEST_FLAGS.routeBetrayal
          : quest.route === 'domination' ? TSUNADE_QUEST_FLAGS.routeDomination : TSUNADE_QUEST_FLAGS.routeNeutral);
      if (!secretQuest) applyEndingConsequences(state, quest);
    }
    pushCityLog(state.city, state.day, 'quest', line, () => state.nextId());
    return { dungeon: dungeonDto(state), line, quest: tsunadeQuestDto(state) };
}

function registerTsunadeBusiness(): void {
  registerTsunadeNarrativeAdapter({
    blockReason: tsunadeChoiceBlockReason,
    applyChoice: applyTsunadeChoiceUnsafe,
  });
}

export function tsunadeQuestChoiceCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => withNarrativeRuntime(state, () => {
    registerTsunadeBusiness();
    const quest = state.tsunadeDebt;
    if (!quest || quest.status !== 'active') throw new Error('Aucune étape active de la quête de Tsunade.');
    const expectedNodeId = typeof payload.nodeId === 'string' ? payload.nodeId : '';
    if (expectedNodeId !== quest.nodeId) throw new Error('Cette décision ne correspond plus au checkpoint courant.');
    const choiceId = typeof payload.choiceId === 'string' ? payload.choiceId : '';
    const node = TSUNADE_SCENARIO[quest.nodeId];
    const choice = node?.choices.find(entry => entry.id === choiceId);
    if (!node || !choice) throw new Error('Ce choix est indisponible dans cette scène.');
    const blocked = tsunadeChoiceBlockReason(state, quest, choice);
    if (blocked) throw new Error(blocked);
    const expectedNpc = tsunadeExpectedNpc(quest.nodeId);
    if (state.surface.position !== 'city' || state.dialogue?.status !== 'ACTIVE' || state.dialogue.targetNpcId !== expectedNpc) {
      throw new Error('Cette décision ne peut être prise que dans la conversation prévue, en ville.');
    }
    const instance = getTsunadeNarrativeInstance(state);
    if (instance === null) throw new Error('Aucune instance narrative de Tsunade.');
    const result = choose({
      instanceId: instance.id,
      revision: instance.revision,
      choiceId,
      minute: currentNarrativeMinute(state),
    });
    processDeadlines(currentNarrativeMinute(state));
    state.dungeon.version += 1;
    const line = typeof result.instance.variables.lastLine === 'string'
      ? result.instance.variables.lastLine
      : 'La scène se termine.';
    return { dungeon: dungeonDto(state), line, quest: tsunadeQuestDto(state) };
  }));
}

function applyEndingConsequences(state: GameState, quest: TsunadeDebtState): void {
  const resolution = quest.decisions.resolution;
  if (resolution === 'support') {
    setStoryFlag(state, 'TSUNADE_CONTRACT_FREED');
    const character = state.dungeon.characters.get('npc-tsunade');
    character?.history.push({ id: `tsunade-contract-freed-${state.day}`, day: state.day, type: 'release', description: 'Le contrat d’âme de Tsunade a été rompu.' });
    applyRelationDelta(state, 'you', 'npc-tsunade', { dimension: 'trust', delta: 15, reason: 'soutien lors de la dette' });
  } else if (resolution === 'takeover') {
    if (state.dungeon.gold < TSUNADE_DEBT_AMOUNT) throw new Error('Il faut 500 or disponibles pour garantir la reprise des comptes.');
    state.services.ledger.apply(state.dungeon, -TSUNADE_DEBT_AMOUNT, `tsunade-takeover:${state.day}`);
    setStoryFlag(state, 'TSUNADE_CARTEL_TAKEOVER');
    state.city.stability = Math.min(100, state.city.stability + 5);
  } else if (resolution === 'dismantle') {
    setStoryFlag(state, 'TSUNADE_CARTEL_DISMANTLED');
    state.city.stability = Math.max(0, state.city.stability - 15);
    state.city.infamy = Math.max(0, state.city.infamy - 10);
  } else if (resolution === 'betrayal') {
    setStoryFlag(state, 'TSUNADE_MARRAINE_ALLIANCE');
    applyRelationDelta(state, 'you', 'npc-tsunade', { dimension: 'trust', delta: -20, reason: 'alliance conclue sans son accord' });
    applyRelationDelta(state, 'you', 'npc-marraine', { dimension: 'trust', delta: 10, reason: 'alliance du cartel' });
  } else if (resolution === 'domination') {
    setStoryFlag(state, 'TSUNADE_CASINO_CONTROLLED');
    state.city.infamy = Math.min(100, state.city.infamy + 10);
    applyRelationDelta(state, 'you', 'npc-tsunade', { dimension: 'respect', delta: -10, reason: 'prise de contrôle du casino' });
  }
}

export function tsunadeQuestStartCommand(state: GameState) {
  return runInTransaction(state, () => withNarrativeRuntime(state, () => {
    registerTsunadeBusiness();
    const result = startQuestUnsafe(state);
    syncTsunadeNarrativeFromQuest(state);
    return result;
  }));
}

export function tsunadeSecretQuestDto(state: GameState): { id: 'la-voie-du-peche-avarice'; status: 'active' | 'completed'; nodeId: string } | null {
  const quest = state.tsunadeDebt;
  if (!quest) return null;
  const status = quest.decisions.secretQuest;
  if (status !== 'active' && status !== 'completed') return null;
  return { id: 'la-voie-du-peche-avarice', status, nodeId: quest.nodeId };
}

/** DTO de statut de la quête pour l’interface. */
export function tsunadeQuestDto(state: GameState) {
  const quest = state.tsunadeDebt ?? null;
  const route = tsunadeQuestRoute(state);
  const debtRevealed = hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected) || quest?.clues.includes('debt-500') === true || route !== null;
  return {
    started: tsunadeQuestStarted(state),
    debtCollected: hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected) || quest?.decisions.debtPaid === true,
    completed: tsunadeQuestCompleted(state),
    route,
    secretQuest: tsunadeSecretQuestDto(state),
    debtAmount: debtRevealed ? TSUNADE_DEBT_AMOUNT.toString() : null,
    routes: {
      love: route === 'love',
      neutral: route === 'neutral',
      betrayal: route === 'betrayal',
      domination: route === 'domination',
    },
    status: quest?.status ?? (hasStoryFlag(state, TSUNADE_QUEST_FLAGS.started) ? 'active' : 'undiscovered'),
    chapter: quest?.chapter ?? 0,
    nodeId: quest?.nodeId ?? null,
    minutesRemaining: minutesRemainingBeforeNight(state),
    objective: quest ? TSUNADE_SCENARIO[quest.nodeId]?.objective ?? 'Reprendre depuis le checkpoint.' : 'Rencontrer Tsunade à la taverne.',
    clues: quest?.clues ?? [],
    history: quest?.history ?? [],
    tokens: quest?.tokens ?? 0,
    casinoRound: quest?.casinoRound ?? null,
    checkpoint: quest?.checkpoint ?? null,
    migratedFromPr57: quest?.migratedFromPr57 ?? false,
  };
}

registerTsunadeBusiness();
