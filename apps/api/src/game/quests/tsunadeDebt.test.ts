import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { tsunadeQuestStartCommand, tsunadeQuestChoiceCommand, tsunadeQuestDto } from './tsunadeDebt.js';
import { newTsunadeDebtState, normalizeTsunadeDebtState } from './tsunadeDebtState.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { npcAccessReason } from '../world/navigation.js';
import { getRelation } from '../relations/engine.js';
import { openDialogueSession } from '../dialogue/engine.js';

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
  const npcId = state.tsunadeDebt?.chapter === 4 || state.tsunadeDebt?.chapter === 5 ? 'marraine' : 'tsunade';
  if (!state.dialogue || state.dialogue.status !== 'ACTIVE' || state.dialogue.targetNpcId !== npcId) {
    state.dialogue = openDialogueSession(state, npcId);
  }
  return tsunadeQuestChoiceCommand(state, { nodeId: state.tsunadeDebt!.nodeId, choiceId });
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

  it('reconstruit les flags PR57 sans inventer les choix ou parties absents', () => {
    const active = normalizeTsunadeDebtState(undefined, { TSUNADE_QUEST_STARTED: true });
    expect(active).toMatchObject({ migratedFromPr57: true, chapter: 2, nodeId: 'ch2.inquiry', history: [], clues: [], route: null });
    const completed = normalizeTsunadeDebtState(undefined, { TSUNADE_QUEST_STARTED: true, TSUNADE_ROUTE_NEUTRAL: true });
    expect(completed).toMatchObject({ migratedFromPr57: true, status: 'completed', chapter: 6, route: 'neutral', history: [], casinoRound: null });
  });
});
