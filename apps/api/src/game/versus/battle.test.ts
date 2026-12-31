import { it, expect } from 'vitest';
import { createGameState, applyRoomAction } from '../../gameState.js';
import { slaveAlly } from '../systems/allies.js';
import { prepare, autoResolve, step } from './battle.js';

it('résout les pièges et combats par les mêmes transitions manuelles et automatiques', () => {
  const run = (automatic: boolean) => {
    const state = createGameState();
    applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    const actor = slaveAlly(state.dungeon.slaves.get('slave-1')!);
    const second = slaveAlly(state.dungeon.slaves.get('slave-2')!);
    const encounter = prepare(state, actor, 123, [second]);
    if (automatic) autoResolve(state, encounter);
    else while (!encounter.raid.complete || encounter.raid.trapPhase === 'result') {
      const target = encounter.raid.battle?.actors.find(a => a.side === 'dungeon' && a.hp > 0);
      step(state, encounter, target?.id);
    }
    expect(encounter.world.events.some(e => e.type === 'TRAP_TRIGGERED')).toBe(true);
    expect(encounter.world.events.some(e => e.type === 'BATTLE_STARTED')).toBe(true);
    expect(() => step(state, encounter)).toThrow();
    return { encounter, rooms: state.dungeon.rooms };
  };
  expect(run(true)).toEqual(run(false));
});
