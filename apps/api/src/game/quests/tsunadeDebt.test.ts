import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { tsunadeChoiceBlockReason, tsunadeExpectedNpc, tsunadeQuestStartCommand, tsunadeQuestChoiceCommand, tsunadeQuestDto } from './tsunadeDebt.js';
import { TSUNADE_SCENARIO } from './tsunadeDebtScenario.js';
import { dialogueDto } from '../dialogue/dto.js';
import { newTsunadeDebtState, normalizeTsunadeDebtState } from './tsunadeDebtState.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { npcAccessReason } from '../world/navigation.js';
import { getRelation } from '../relations/engine.js';
import { openDialogueSession } from '../dialogue/engine.js';
import { budgetSpentOf, rewardHistory } from '../progression/rewards.js';
import { startMission } from '../missions/engine.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  ensureCityState(state);
  state.surface.position = 'city';
  state.surface.district = 'tavern';
  state.surface.knownNpcs.tsunade = 'tavern';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function choose(state: ReturnType<typeof readyState>, choiceId: string) {
  const npcId = tsunadeExpectedNpc(state.tsunadeDebt!.nodeId);
  if (!state.dialogue || state.dialogue.status !== 'ACTIVE' || state.dialogue.targetNpcId !== npcId) {
    state.dialogue = openDialogueSession(state, npcId);
  }
  return tsunadeQuestChoiceCommand(state, { nodeId: state.tsunadeDebt!.nodeId, choiceId });
}

function chapterFiveState() {
  const state = readyState();
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.marraine = 'city-streets';
  state.tsunadeDebt = newTsunadeDebtState();
  state.tsunadeDebt.chapter = 5;
  state.tsunadeDebt.nodeId = 'ch5.confrontation';
  state.tsunadeDebt.checkpoint = { chapter: 5, nodeId: 'ch5.confrontation' };
  state.dialogue = openDialogueSession(state, 'marraine');
  return state;
}

function chapterFiveChoice(state: ReturnType<typeof chapterFiveState>, id: string) {
  const choice = TSUNADE_SCENARIO[state.tsunadeDebt!.nodeId]!.choices.find(entry => entry.id === id);
  if (!choice) throw new Error(`Choix absent : ${id}`);
  return choice;
}

describe('refonte de la dette de Tsunade', () => {
  it('ouvre le chapitre un sans révéler ni débiter les 500 or', () => {
    const state = readyState();
    const gold = state.dungeon.gold;
    state.dialogue = openDialogueSession(state, 'tsunade');
    const result = tsunadeQuestStartCommand(state);
    expect(result.line).toContain('malchance');
    expect(state.dungeon.gold).toBe(gold);
    expect(tsunadeQuestDto(state)).toMatchObject({ chapter: 1, debtAmount: null, status: 'active' });
  });

  it('refuse une ouverture directe hors du dialogue de Tsunade à la taverne', () => {
    const state = readyState();
    state.surface.position = 'helliyard';
    expect(() => tsunadeQuestStartCommand(state)).toThrow('auprès de Tsunade');
    expect(state.tsunadeDebt).toBeUndefined();
  });

  it('refuse un choix obsolète sans mutation', () => {
    const state = readyState();
    state.dialogue = openDialogueSession(state, 'tsunade');
    tsunadeQuestStartCommand(state);
    const before = structuredClone(state.tsunadeDebt);
    expect(() => tsunadeQuestChoiceCommand(state, { nodeId: 'ch2.inquiry', choiceId: 'tsunade.c2.note' })).toThrow('checkpoint courant');
    expect(state.tsunadeDebt).toEqual(before);
  });

  it('recoupe plusieurs pistes avant de révéler le montant et conserve les indices', () => {
    const state = readyState();
    state.dialogue = openDialogueSession(state, 'tsunade');
    tsunadeQuestStartCommand(state);
    choose(state, 'tsunade.c1.observe');
    choose(state, 'tsunade.c1.tell-observation');
    choose(state, 'tsunade.c1.ask-losses');
    choose(state, 'tsunade.c1.ask-dealer');
    expect(state.tsunadeDebt?.chapter).toBe(2);
    expect(state.tsunadeDebt?.clues).toEqual(['table-pattern', 'underground-games']);
    choose(state, 'tsunade.c2.talk');
    choose(state, 'tsunade.c2.contract');
    expect(state.tsunadeDebt?.clues).toContain('debt-500');
    expect(tsunadeQuestDto(state).debtAmount).toBe('500');
  });

  it('ne révèle pas la Marraine avant le chapitre quatre et la rend joignable après', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.lead';
    expect(npcAccessReason(state, 'marraine')).toContain('reste un nom');
    state.tsunadeDebt.chapter = 4;
    state.surface.district = 'city-streets';
    expect(npcAccessReason(state, 'marraine')).toBeUndefined();
  });

  it('protège les deux PNJ indispensables contre les indisponibilités et les anciens transferts à Helliyard', () => {
    for (const npcId of ['tsunade', 'marraine'] as const) {
      for (const status of ['dead', 'fleeing', 'disappeared', 'resident', 'employed', 'recruited', 'captured', 'detained', 'enslaved'] as const) {
        const state = readyState();
        state.surface.district = npcId === 'tsunade' ? 'tavern' : 'city-streets';
        state.surface.service = npcId === 'tsunade' ? 'tavern' : null;
        state.surface.knownNpcs[npcId] = npcId === 'tsunade' ? 'tavern' : 'city-streets';
        state.tsunadeDebt = newTsunadeDebtState();
        if (npcId === 'marraine') state.tsunadeDebt.chapter = 4;
        const character = state.dungeon.characters.get(`npc-${npcId}`);
        if (character) character.status = status;
        expect(npcAccessReason(state, npcId), `${npcId} / ${status}`).toBeTruthy();
      }

      const legacy = readyState();
      legacy.surface.district = npcId === 'tsunade' ? 'tavern' : 'city-streets';
      legacy.surface.service = npcId === 'tsunade' ? 'tavern' : null;
      legacy.surface.knownNpcs[npcId] = npcId === 'tsunade' ? 'tavern' : 'city-streets';
      legacy.tsunadeDebt = newTsunadeDebtState();
      if (npcId === 'marraine') legacy.tsunadeDebt.chapter = 4;
      const character = legacy.dungeon.characters.get(`npc-${npcId}`);
      if (character) character.status = 'free';
      // Old transfer saves can retain the legacy resident row without a
      // matching modern status or urban-registry receipt on the NPC record.
      legacy.dungeon.slaves.set(`legacy-transfer-${npcId}`, { originNpcId: npcId } as never);
      expect(npcAccessReason(legacy, npcId)).toMatch(/Helliyard|donjon/);

      const onMission = readyState();
      onMission.surface.district = npcId === 'tsunade' ? 'tavern' : 'city-streets';
      onMission.surface.service = npcId === 'tsunade' ? 'tavern' : null;
      onMission.surface.knownNpcs[npcId] = npcId === 'tsunade' ? 'tavern' : 'city-streets';
      onMission.tsunadeDebt = newTsunadeDebtState();
      if (npcId === 'marraine') onMission.tsunadeDebt.chapter = 4;
      const agentId = npcId === 'marraine' ? 'npc-kuroba_marraine' : 'npc-tsunade';
      if (npcId === 'marraine') {
        onMission.dungeon.characters.set(agentId, { id: agentId, originNpcId: 'kuroba_Marraine', status: 'free' } as never);
      }
      const missions = { missions: [] as ReturnType<typeof startMission>[] };
      startMission(missions, { id: `mission-${npcId}`, kind: 'gather', agentId, now: 0, seed: npcId }, new Set([agentId]), 1);
      onMission.missions = missions;
      expect(npcAccessReason(onMission, npcId)).toMatch(/mission/);
    }
  });

  it('résout l’alias visuel kuroba_marraine vers le PNJ canonique de la quête', () => {
    const state = readyState();
    state.surface.district = 'city-streets';
    state.surface.knownNpcs.marraine = 'city-streets';
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 4;
    state.tsunadeDebt.nodeId = 'ch4.reveal';
    const dialogue = openDialogueSession(state, 'kuroba_Marraine');
    expect(dialogue.targetNpcId).toBe('marraine');
    expect(dialogueDto(state, dialogue).actions.some(action => action.id === 'tsunade-quest-choice-tsunade.c4.contract')).toBe(true);
  });

  it('migre une session PR59 de kuroba_marraine vers la conversation canonique sans la réactiver', () => {
    const state = readyState();
    state.surface.district = 'city-streets';
    state.surface.knownNpcs.marraine = 'city-streets';
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 4;
    state.tsunadeDebt.nodeId = 'ch4.reveal';
    const session = openDialogueSession(state, 'marraine');
    session.targetNpcId = 'kuroba_Marraine';
    session.targetCharacterId = 'npc-kuroba_marraine';
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.dialogue).toMatchObject({ targetNpcId: 'marraine', targetCharacterId: 'npc-marraine', status: 'SUSPENDED' });
  });

  it('refuse une transition de quête quand Tsunade a été transférée après l’ouverture du dialogue', () => {
    const state = readyState();
    state.dialogue = openDialogueSession(state, 'tsunade');
    tsunadeQuestStartCommand(state);
    const character = state.dungeon.characters.get('npc-tsunade');
    expect(character).toBeDefined();
    if (character) character.status = 'resident';
    const before = structuredClone(state.tsunadeDebt);
    expect(() => tsunadeQuestChoiceCommand(state, { nodeId: 'ch1.tavern', choiceId: 'tsunade.c1.observe' })).toThrow(/Helliyard/);
    expect(state.tsunadeDebt).toEqual(before);
  });

  it('sauvegarde une main de casino sans changer la pioche au rechargement', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.casino';
    choose(state, 'tsunade.c3.blackjack');
    const round = structuredClone(state.tsunadeDebt.casinoRound);
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.tsunadeDebt?.casinoRound).toEqual(round);
    const first = choose(state, 'tsunade.c3.hit').line;
    const second = choose(restored, 'tsunade.c3.hit').line;
    expect(second).toBe(first);
    expect(restored.tsunadeDebt?.casinoRound?.playerCards).toEqual(state.tsunadeDebt?.casinoRound?.playerCards);
  });

  it('abandonne atomiquement vers le résultat sans rembourser ni autoriser une seconde abandon', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.casino';
    choose(state, 'tsunade.c3.blackjack');
    const tokens = state.tsunadeDebt.tokens;
    choose(state, 'tsunade.c3.fold');
    expect(state.tsunadeDebt?.nodeId).toBe('ch3.casino-result');
    expect(state.tsunadeDebt?.casinoRound?.turn).toBe('abandoned');
    expect(state.tsunadeDebt?.casinoRound?.result).toBe('loss');
    expect(state.tsunadeDebt?.decisions.casinoResult).toBe('abandoned');
    expect(state.tsunadeDebt?.tokens).toBe(tokens);
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.tsunadeDebt?.nodeId).toBe('ch3.casino-result');
    expect(() => choose(restored, 'tsunade.c3.fold')).toThrow();
    expect(restored.tsunadeDebt?.tokens).toBe(tokens);
    choose(restored, 'tsunade.c3.copy');
    expect(restored.tsunadeDebt?.chapter).toBe(4);
    expect(restored.tsunadeDebt?.nodeId).toBe('ch4.reveal');
  });

  it('refuse les mises sans jetons et n’utilise jamais l’or comme jetons', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.casino';
    state.tsunadeDebt.tokens = 0;
    const gold = state.dungeon.gold;
    expect(() => choose(state, 'tsunade.c3.blackjack')).toThrow('deux jetons');
    expect(state.dungeon.gold).toBe(gold);
    expect(state.tsunadeDebt.casinoRound).toBeNull();
  });

  it('applique une conclusion distincte et concrète, sans asservissement implicite', () => {
    const state = readyState();
    state.surface.district = 'city-streets';
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 5;
    state.tsunadeDebt.nodeId = 'ch5.confrontation';
    state.tsunadeDebt.decisions.askedForContract = true;
    const before = state.dungeon.gold;
    choose(state, 'tsunade.c5.support');
    expect(state.tsunadeDebt?.route).toBe('love');
    expect(state.storyFlags.TSUNADE_CONTRACT_FREED).toBe(true);
    expect(state.dungeon.gold).toBe(before);
    expect([...state.dungeon.slaves.values()].some(slave => slave.originNpcId === 'tsunade')).toBe(false);
    expect(getRelation(state, 'you', 'npc-tsunade')?.trust).toBe(15);
  });

  it('lance un vrai combat urbain contre Kuroba et le sauvegarde comme checkpoint en attente', () => {
    const state = readyState();
    state.surface.district = 'city-streets';
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 5;
    state.tsunadeDebt.nodeId = 'ch5.confrontation';
    choose(state, 'tsunade.c5.face-marraine');
    expect(state.urbanBattle?.npcId).toBe('marraine');
    expect(state.urbanBattle?.cause).toBe('quest');
    expect(state.tsunadeDebt?.status).toBe('waiting');
    expect(restoreSave(createGameState(), exportSave(state)).tsunadeDebt?.status).toBe('waiting');
  });

  it('propose le personnel, une seconde partie et l’enquête sans mise', () => {
    const state = readyState();
    state.tsunadeDebt = newTsunadeDebtState();
    state.tsunadeDebt.chapter = 3;
    state.tsunadeDebt.nodeId = 'ch3.casino';
    const tokens = state.tsunadeDebt.tokens;
    choose(state, 'tsunade.c3.staff-talk');
    expect(state.tsunadeDebt?.nodeId).toBe('ch3.staff');
    choose(state, 'tsunade.c3.staff-croupier');
    expect(state.tsunadeDebt?.clues).toContain('dealer-method');
    choose(state, 'tsunade.c3.staff-serveuse');
    expect(state.tsunadeDebt?.nodeId).toBe('ch3.casino-result');
    expect(state.tsunadeDebt?.decisions.staffAlliance).toBe(true);
    expect(state.tsunadeDebt?.clues).toContain('staff-testimony');
    choose(state, 'tsunade.c3.replay');
    expect(state.tsunadeDebt?.nodeId).toBe('ch3.casino');
    choose(state, 'tsunade.c3.ledger');
    expect(state.tsunadeDebt?.chapter).toBe(4);
    expect(state.tsunadeDebt?.decisions.casinoBypassed).toBe(true);
    expect(state.tsunadeDebt?.tokens).toBe(tokens);
  });

  it('conditionne les issues du chapitre cinq aux garanties, preuves et alliances', () => {
    const state = chapterFiveState();
    const quest = state.tsunadeDebt!;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.support'))).toMatch(/garantie/);
    quest.decisions.askedForContract = true;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.support'))).toBeNull();
    state.dungeon.gold = 1_000n;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.retake'))).toMatch(/prouvés/);
    quest.clues.push('ledger-proof');
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.retake'))).toBeNull();
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.dismantle'))).toBeNull();
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.ally'))).toMatch(/contact/);
    quest.decisions.casinoMetContact = true;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.ally'))).toBeNull();
    quest.decisions.rejectedOffer = true;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.ally'))).toMatch(/close/);
  });

  it('lie le contrôle du casino à une victoire et aux comptes vérifiés', () => {
    const state = chapterFiveState();
    const quest = state.tsunadeDebt!;
    quest.decisions.spiedOnCartel = true;
    quest.decisions.casinoChoice = 'blackjack';
    quest.decisions.casinoResult = 'loss';
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.control-casino'))).toMatch(/victoire/);
    quest.decisions.casinoResult = 'win';
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.control-casino'))).toBeNull();
    quest.decisions.casinoBypassed = true;
    expect(tsunadeChoiceBlockReason(state, quest, chapterFiveChoice(state, 'tsunade.c5.control-casino'))).toMatch(/fréquenté/);
  });

  it('expose le nœud, le temps disponible après le retour et verrouille un choix trop long', () => {
    const state = chapterFiveState();
    state.tsunadeDebt!.decisions.askedForContract = true;
    state.city.minuteOfDay = 1_100;
    expect(dialogueDto(state, state.dialogue!).quest?.minutesRemaining).toBe(55);
    expect(tsunadeQuestDto(state).minutesRemaining).toBe(55);
    state.city.minuteOfDay = 1_190;
    const dto = dialogueDto(state, state.dialogue!);
    const action = dto.actions.find(entry => entry.id === 'tsunade-quest-choice-tsunade.c5.support');
    expect(dto.quest?.nodeId).toBe('ch5.confrontation');
    expect(dto.quest?.minutesRemaining).toBe(0);
    expect(tsunadeQuestDto(state).minutesRemaining).toBe(0);
    expect(action?.minutes).toBe(30);
    expect(action?.enabled).toBe(false);
    expect(action?.disabledReason).toMatch(/Temps|journée/);
    expect(() => choose(state, 'tsunade.c5.support')).toThrow(/Temps|journée/);
  });

  it('crée la voie secrète de l’avarice après la domination et la couronne une seule fois', () => {
    const state = chapterFiveState();
    const quest = state.tsunadeDebt!;
    quest.decisions.spiedOnCartel = true;
    quest.decisions.casinoChoice = 'dice';
    quest.decisions.casinoResult = 'win';
    const skillPoints = state.player.skillPoints;
    choose(state, 'tsunade.c5.control-casino');
    expect(quest.nodeId).toBe('ch6.greed');
    expect(quest.status).toBe('active');
    expect(quest.decisions.secretQuest).toBe('active');
    expect(tsunadeQuestDto(state).completed).toBe(false);
    expect(tsunadeQuestDto(state).secretQuest).toMatchObject({ id: 'la-voie-du-peche-avarice', status: 'active' });
    expect(state.storyFlags.SIN_QUEST_IV_GREED_STARTED).toBe(true);
    expect(state.storyFlags.SIN_QUEST_IV_GREED).toBeUndefined();
    expect(dialogueDto(state, state.dialogue!).quest?.secretQuest?.status).toBe('active');
    choose(state, 'tsunade.greed.collect');
    expect(quest.nodeId).toBe('ch6.greed-ledger');
    expect(quest.checkpoint.nodeId).toBe('ch6.greed-ledger');
    choose(state, 'tsunade.greed.bind');
    choose(state, 'tsunade.greed.crown');
    expect(quest.status).toBe('completed');
    expect(quest.nodeId).toBe('ch6.epilogue');
    expect(quest.decisions.secretQuest).toBe('completed');
    expect(state.storyFlags.SIN_QUEST_IV_GREED).toBe(true);
    expect(state.player.skillPoints).toBe(skillPoints + 4);
    expect(budgetSpentOf(state, 'sins.reserved')).toBe(4);
    expect(rewardHistory(state).filter(record => record.id === 'sin-quest-iv-greed')).toHaveLength(1);
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.storyFlags.SIN_QUEST_IV_GREED).toBe(true);
    expect(restored.tsunadeDebt?.decisions.secretQuest).toBe('completed');
    expect(restored.player.skillPoints).toBe(state.player.skillPoints);
    expect(() => choose(restored, 'tsunade.greed.crown')).toThrow();
    const restoredAgain = restoreSave(createGameState(), exportSave(restored));
    expect(restoredAgain.player.skillPoints).toBe(skillPoints + 4);
    expect(budgetSpentOf(restoredAgain, 'sins.reserved')).toBe(4);
    expect(rewardHistory(restoredAgain).filter(record => record.id === 'sin-quest-iv-greed')).toHaveLength(1);
  });

  it('permet de refermer la voie secrète sans débloquer la couronne', () => {
    const state = chapterFiveState();
    const quest = state.tsunadeDebt!;
    quest.decisions.spiedOnCartel = true;
    quest.decisions.casinoChoice = 'dice';
    quest.decisions.casinoResult = 'win';
    const skillPoints = state.player.skillPoints;
    choose(state, 'tsunade.c5.control-casino');
    choose(state, 'tsunade.greed.refuse');
    expect(quest.status).toBe('completed');
    expect(quest.decisions.secretQuest).toBe('completed');
    expect(state.storyFlags.SIN_QUEST_IV_GREED_REFUSED).toBe(true);
    expect(state.storyFlags.SIN_QUEST_IV_GREED).toBeUndefined();
    expect(state.player.skillPoints).toBe(skillPoints);
  });

  it('aligne les verrous du DTO et de la commande sur les ressources et les preuves', () => {
    const cases: Array<{
      id: string;
      reason: RegExp;
      setup: (state: ReturnType<typeof chapterFiveState>) => void;
    }> = [
      { id: 'tsunade.c5.support', reason: /garantie/, setup: () => {} },
      { id: 'tsunade.c5.retake', reason: /500 or/, setup: state => { state.dungeon.gold = 0n; state.tsunadeDebt!.clues.push('ledger-proof'); } },
      { id: 'tsunade.c5.retake', reason: /prouvés/, setup: state => { state.dungeon.gold = 1_000n; } },
      { id: 'tsunade.c5.ally', reason: /contact/, setup: () => {} },
    ];
    for (const entry of cases) {
      const state = chapterFiveState();
      entry.setup(state);
      const action = dialogueDto(state, state.dialogue!).actions.find(item => item.id === `tsunade-quest-choice-${entry.id}`);
      expect(action?.enabled).toBe(false);
      expect(action?.disabledReason).toMatch(entry.reason);
      expect(() => choose(state, entry.id)).toThrow(entry.reason);
    }
    const casino = readyState();
    casino.tsunadeDebt = newTsunadeDebtState();
    casino.tsunadeDebt.chapter = 3;
    casino.tsunadeDebt.nodeId = 'ch3.casino';
    casino.tsunadeDebt.tokens = 0;
    casino.dialogue = openDialogueSession(casino, 'tsunade');
    const action = dialogueDto(casino, casino.dialogue).actions.find(item => item.id === 'tsunade-quest-choice-tsunade.c3.blackjack');
    expect(action?.enabled).toBe(false);
    expect(action?.disabledReason).toMatch(/deux jetons/);
    expect(() => choose(casino, 'tsunade.c3.blackjack')).toThrow(/deux jetons/);
  });

  it('reconstruit les flags PR57 sans inventer les choix ou parties absents', () => {
    const active = normalizeTsunadeDebtState(undefined, { TSUNADE_QUEST_STARTED: true });
    expect(active).toMatchObject({ migratedFromPr57: true, chapter: 2, nodeId: 'ch2.inquiry', history: [], clues: [], route: null });
    const completed = normalizeTsunadeDebtState(undefined, { TSUNADE_QUEST_STARTED: true, TSUNADE_ROUTE_NEUTRAL: true });
    expect(completed).toMatchObject({ migratedFromPr57: true, status: 'completed', chapter: 6, route: 'neutral', history: [], casinoRound: null });
  });

  it('migre le checkpoint PR59 abandonné sans toucher aux jetons ni à l’historique, même après deux recharges', () => {
    const state = readyState();
    const quest = newTsunadeDebtState();
    quest.chapter = 3;
    quest.nodeId = 'ch3.blackjack';
    quest.checkpoint = { chapter: 3, nodeId: 'ch3.blackjack' };
    quest.tokens = 6;
    quest.history = ['tsunade.c3.blackjack', 'tsunade.c3.fold'];
    quest.decisions.casinoChoice = 'blackjack';
    quest.decisions.casinoResult = 'abandoned';
    quest.casinoRound = {
      game: 'blackjack', seed: 33, deck: [2, 7, 9], playerCards: [10, 8], dealerCards: [4, 6],
      turn: 'abandoned', wager: 2, tokensBefore: 8, result: 'loss',
    };
    state.tsunadeDebt = quest;
    const tokens = quest.tokens;
    const history = [...quest.history];

    const first = restoreSave(createGameState(), exportSave(state));
    expect(first.tsunadeDebt).toMatchObject({ chapter: 3, nodeId: 'ch3.casino-result', checkpoint: { chapter: 3, nodeId: 'ch3.casino-result' } });
    expect(first.tsunadeDebt?.tokens).toBe(tokens);
    expect(first.tsunadeDebt?.history).toEqual(history);
    const second = restoreSave(createGameState(), exportSave(first));
    expect(second.tsunadeDebt).toMatchObject({ chapter: 3, nodeId: 'ch3.casino-result', checkpoint: { chapter: 3, nodeId: 'ch3.casino-result' } });
    expect(second.tsunadeDebt?.tokens).toBe(tokens);
    expect(second.tsunadeDebt?.history).toEqual(history);
  });
});
