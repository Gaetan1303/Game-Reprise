import type { GameState } from '../state/types.js';
import { setStoryFlag } from '../systems/narrative.js';
import {
  activateDialogue,
  appendLine,
  createDialogueSession,
  touchDialogue,
} from '../dialogue/state.js';
import { TSUNADE_SCENARIO } from './tsunadeDebtScenario.js';
import { npcPermanentlyUnavailableFromCity } from '../world/navigation.js';
import { syncTsunadeNarrativeFromQuest } from './tsunadeNarrativeState.js';

export const TSUNADE_MARRAINE_ABSENCE_EPILOGUE = 'Kuroba Marraine a disparu. Le cartel reste en place et les comptes demeurent irrésolus ; rien ne permet d’appeler cela un démantèlement.';

export type TsunadeBattleOutcome = 'victory' | 'defeat' | 'fled' | 'stalemate';

export function isTsunadeMarraineArcActive(state: GameState): boolean {
  const quest = state.tsunadeDebt;
  return quest !== null && quest !== undefined && quest.status !== 'completed' && quest.chapter >= 4;
}

export function isTsunadeMarraineQuestBattleReady(state: GameState): boolean {
  const quest = state.tsunadeDebt;
  return quest?.status === 'waiting' && quest.chapter === 5 && quest.nodeId === 'ch5.confrontation';
}

export function isTsunadeMarraineGone(state: GameState): boolean {
  const character = state.dungeon.characters.get('npc-marraine');
  return character === undefined || npcPermanentlyUnavailableFromCity(state, 'marraine');
}

export function noteTsunadeMarraineBattleOutcome(state: GameState, outcome: Exclude<TsunadeBattleOutcome, 'victory'> | 'victory-declined'): void {
  const quest = state.tsunadeDebt;
  if (!quest || quest.status === 'completed' || quest.chapter < 4) return;
  quest.status = 'active';
  quest.decisions.combatOutcome = outcome;
  quest.checkpoint = { chapter: quest.chapter, nodeId: quest.nodeId };
  syncTsunadeNarrativeFromQuest(state);
}

export function settleTsunadeMarraineBattle(state: GameState, choice: 'execute' | 'decline'): void {
  const quest = state.tsunadeDebt;
  if (!quest || quest.status !== 'waiting' || quest.nodeId !== 'ch5.confrontation' ||
      state.urbanBattle?.npcId !== 'marraine' || state.urbanBattle.cause !== 'quest') {
    throw new Error('Cette résolution ne correspond pas au rendez-vous de Kuroba Marraine.');
  }
  if (choice === 'decline') {
    quest.decisions.combatOutcome = 'victory-declined';
    quest.status = 'active';
    quest.checkpoint = { chapter: quest.chapter, nodeId: quest.nodeId };
    syncTsunadeNarrativeFromQuest(state);
    return;
  }
  quest.decisions.combatOutcome = 'victory';
  quest.decisions.resolution ??= 'support';
  quest.status = 'completed';
  quest.route = 'love';
  quest.neutralOutcome = null;
  quest.chapter = 6;
  quest.nodeId = 'ch6.epilogue';
  quest.checkpoint = { chapter: 6, nodeId: 'ch6.epilogue' };
  setStoryFlag(state, 'TSUNADE_ROUTE_LOVE');
  setStoryFlag(state, 'TSUNADE_CONTRACT_FREED');
  const tsunade = state.dungeon.characters.get('npc-tsunade');
  tsunade?.history.push({ id: `tsunade-contract-freed-${state.day}`, day: state.day, type: 'release', description: 'Le contrat d’âme de Tsunade a été rompu après la chute de Kuroba Marraine.' });
  syncTsunadeNarrativeFromQuest(state);
}

export function reconcileTsunadeMarrainePresence(state: GameState): void {
  const quest = state.tsunadeDebt;
  if (!quest || quest.chapter < 4 || !isTsunadeMarraineGone(state)) return;
  const secretQuest = quest.decisions.secretQuest === 'active';
  if (quest.status === 'completed' && !secretQuest) return;
  if (state.urbanBattle?.npcId === 'marraine' && state.urbanBattle.phase === 'awaiting-resolution') return;
  if (secretQuest) {
    quest.decisions.secretQuest = 'completed';
    quest.decisions.greedRefused = true;
    setStoryFlag(state, 'SIN_QUEST_IV_GREED_REFUSED');
  }
  const previous = quest.decisions.resolution;
  const resolution = previous === 'support' || previous === 'betrayal' || previous === 'domination' || previous === 'dismantle'
    ? previous : 'marraine-absent';
  quest.decisions.combatOutcome ??= 'npc-disappeared';
  quest.decisions.resolution = resolution;
  quest.status = 'completed';
  quest.route = resolution === 'support' ? 'love' : resolution === 'betrayal' ? 'betrayal' : resolution === 'domination' ? 'domination' : 'neutral';
  quest.neutralOutcome = resolution === 'dismantle' ? 'dismantle' : resolution === 'marraine-absent' ? 'marraine-absent' : null;
  quest.chapter = 6;
  quest.nodeId = 'ch6.epilogue';
  quest.checkpoint = { chapter: 6, nodeId: 'ch6.epilogue' };
  setStoryFlag(state, quest.route === 'love' ? 'TSUNADE_ROUTE_LOVE'
    : quest.route === 'betrayal' ? 'TSUNADE_ROUTE_BETRAYAL'
      : quest.route === 'domination' ? 'TSUNADE_ROUTE_DOMINATION' : 'TSUNADE_ROUTE_NEUTRAL');
  if (resolution === 'support') setStoryFlag(state, 'TSUNADE_CONTRACT_FREED');
  if (resolution === 'marraine-absent') setStoryFlag(state, 'TSUNADE_MARRAINE_ABSENT');
  syncTsunadeNarrativeFromQuest(state);
}

export function resumeTsunadeDialogueAfterBattle(state: GameState): void {
  const quest = state.tsunadeDebt;
  const session = state.dialogue;
  if (!quest || !session || session.status !== 'SUSPENDED') return;
  if (session.targetNpcId !== 'marraine' && session.targetNpcId !== 'tsunade') return;
  if (session.targetNpcId === 'marraine' && isTsunadeMarraineGone(state)) {
    const tsunade = state.dungeon.characters.get('npc-tsunade');
    session.status = 'CLOSED';
    state.dialogue = null;
    state.dialogueQueue = (state.dialogueQueue ?? []).filter(entry => entry !== session);
    if (tsunade && tsunade.status !== 'dead' && tsunade.status !== 'disappeared') {
      // The epilogue belongs at the tavern. A resolved street fight must not
      // reopen a Tsunade session in a district where her actions are blocked.
      state.surface.position = 'city';
      state.surface.district = 'tavern';
      state.surface.service = 'tavern';
      state.surface.knownNpcs.tsunade = 'tavern';
      state.activeTownLocationId = 'tavern';
      state.activeView = 'town-location';
      const epilogue = quest.decisions.resolution === 'marraine-absent'
        ? TSUNADE_MARRAINE_ABSENCE_EPILOGUE
        : TSUNADE_SCENARIO['ch6.epilogue']!.line;
      const replacement = createDialogueSession(state, 'tsunade', 'tavern', epilogue, false);
      replacement.currentNodeId = quest.nodeId;
      activateDialogue(state, replacement);
    }
    return;
  }
  activateDialogue(state, session);
  const node = TSUNADE_SCENARIO[quest.nodeId];
  if (node && session.history.at(-1)?.text !== node.line) appendLine(state, session, 'narration', node.line);
  touchDialogue(state, session);
}
