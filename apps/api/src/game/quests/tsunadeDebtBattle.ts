import type { GameState } from '../state/types.js';
import { setStoryFlag } from '../systems/narrative.js';

/** Resolve the real urban encounter without turning a win into an intimate pact. */
export function settleTsunadeMarraineBattle(state: GameState, choice: 'execute' | 'decline'): void {
  const quest = state.tsunadeDebt;
  if (!quest || quest.status !== 'waiting' || quest.nodeId !== 'ch5.confrontation' || state.urbanBattle?.npcId !== 'marraine') {
    throw new Error('Cette résolution ne correspond pas au rendez-vous de Kuroba Marraine.');
  }
  quest.decisions.combatOutcome = choice === 'execute' ? 'victory' : 'victory-declined';
  quest.status = choice === 'execute' ? 'completed' : 'active';
  if (choice === 'execute') {
    quest.route = 'love';
    quest.chapter = 6;
    quest.nodeId = 'ch6.epilogue';
    quest.checkpoint = { chapter: 6, nodeId: 'ch6.epilogue' };
    setStoryFlag(state, 'TSUNADE_ROUTE_LOVE');
    setStoryFlag(state, 'TSUNADE_CONTRACT_FREED');
    const tsunade = state.dungeon.characters.get('npc-tsunade');
    tsunade?.history.push({ id: `tsunade-contract-freed-${state.day}`, day: state.day, type: 'release', description: 'Le contrat d’âme de Tsunade a été rompu après la chute de Kuroba Marraine.' });
  }
}
