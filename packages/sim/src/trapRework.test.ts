import { describe, expect, it } from 'vitest';
import { createDungeon, type Room } from '../../domain/src/models.js';
import { createOccupantPolicies } from '../../domain/src/occupants.js';
import { RaidSim, createRaidState } from './raidSim.js';
import { World } from './world.js';

function fixture() {
  const room: Room = { id: 'room', dungeonId: 'd', kind: 'trap_room', title: 'Arsenal', tier: 2,
    mediaId: null, x: 0, y: 0, occupants: ['first', 'second'].map(id => ({
      kind: 'trap' as const, id, trapId: id, armed: true, damage: 10, trigger: 'room_entry' as const,
      delayTicks: 0, cooldownTicks: 4, cooldownUntilTick: 0, effect: 'damage' as const,
      magnitude: id === 'first' ? 10 : 20, durationTicks: 0, lastTriggeredRaiderId: null,
    })) };
  const dungeon = createDungeon('d', 'Test', 0n, [room]);
  const world = new World({ next: (() => { let n = 0; return () => `e-${n++}`; })() });
  const sim = new RaidSim(world, createOccupantPolicies(), { next: () => 0 }, []);
  const raid = createRaidState(['room']);
  return { dungeon, world, sim, raid };
}

describe('tactical trap encounter', () => {
  it('selects one installed trap, resolves it once, then exposes hero and result phases', () => {
    const { dungeon, world, sim, raid } = fixture();
    sim.step(dungeon, raid);
    expect(raid.trapPhase).toBe('selection');
    expect(() => sim.endTurn(dungeon, raid)).toThrow('Choisissez');
    sim.triggerTrap(dungeon, raid, 'second');
    expect(raid.trapPhase).toBe('trap');
    expect(raid.raider.hp).toBe(80);
    const eventCount = world.events.length;
    const phaseBefore = raid.trapPhase;
    expect(() => sim.endTurn(dungeon, raid)).toThrow('Continue the trap turn');
    expect(raid.trapPhase).toBe(phaseBefore);
    expect(raid.raider.hp).toBe(80);
    expect(world.events).toHaveLength(eventCount);
    expect(() => sim.triggerTrap(dungeon, raid, 'first')).toThrow('terminée');
    sim.continueTrapTurn(raid);
    expect(raid.trapPhase).toBe('hero');
    sim.endTurn(dungeon, raid);
    expect(raid.trapPhase).toBe('result');
    sim.endTurn(dungeon, raid);
    expect(raid.inCorridor).toBe(true);
    expect(world.events.filter(event => event.type === 'TRAP_TRIGGERED')).toHaveLength(1);
  });

  it('holds a lethal trap result for confirmation without entering the corridor', () => {
    const { dungeon, sim, raid } = fixture();
    const trap = dungeon.rooms.get('room')?.occupants.find(item => item.id === 'first');
    if (!trap || trap.kind !== 'trap') throw new Error('Missing fixture trap.');
    trap.magnitude = 200;
    sim.step(dungeon, raid);
    sim.triggerTrap(dungeon, raid, trap.id);
    expect(raid.complete).toBe(true);
    expect(raid.trapPhase).toBe('result');
    expect(raid.inCorridor).toBe(false);
    sim.endTurn(dungeon, raid);
    expect(raid.trapEncounter).toBeNull();
    expect(raid.inCorridor).toBe(false);
  });
});
