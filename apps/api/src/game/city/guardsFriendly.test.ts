import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, type GameState } from '../../gameState.js';
import { cityEventById } from '../../../../../packages/content/src/index.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';
import { applyCityCommand } from './commands.js';
import { ensureCityState } from './state.js';

function readyState(): GameState {
  const state = createGameState();
  applyGlobalAction(state, 'set-difficulty', { difficulty: 'normal' });
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  return state;
}

function winOver(state: GameState, npcId: string): void {
  const base = normalizeNpcChainSnapshot(state.npcs, state.day);
  state.npcs = {
    ...base,
    states: [
      ...base.states.filter((entry) => entry.npcId !== npcId),
      {
        npcId, attachment: 80, convoitise: 0, allegiance: 'holder', holderId: null, hypnoUntilTick: 0,
        infiltrated: false, discretion: 100, suspicion: 0, geassed: false, brokenAtDay: null, stolenAtDay: null,
      },
    ],
  };
}

/** Counts how many walks end on a patrol encounter over many days. */
function guardEncounters(state: GameState, walks: number): number {
  const city = ensureCityState(state);
  let guards = 0;
  for (let walk = 0; walk < walks; walk += 1) {
    state.day = 1 + walk;
    city.minuteOfDay = 480;
    city.pendingEvent = null;
    city.lastEventDay = {};
    city.consumedEventIds = [];
    city.chaosBp = 0;
    applyCityCommand(state, 'city-explore', { requestId: `walk-${walk}` });
    const pending = city.pendingEvent;
    if (pending !== null && cityEventById(pending.definitionId)?.category === 'guard') guards += 1;
  }
  return guards;
}

describe('guards and knights of the order', () => {
  it('patrol encounters happen normally, and stop once a guard or knight is won over', () => {
    expect(guardEncounters(readyState(), 300)).toBeGreaterThan(5);

    const friendly = readyState();
    winOver(friendly, 'olivier');
    expect(guardEncounters(friendly, 300)).toBe(0);
  });
});
