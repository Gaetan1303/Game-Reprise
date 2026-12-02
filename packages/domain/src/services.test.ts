import { describe, expect, it } from 'vitest';
import { createDungeon, type Room, type Slave } from './models.js';
import {
  createOccupantPolicies,
  DayEconomyService,
  IncomeCalculator,
  LedgerService,
  RoomPlacementService,
  SlaveAssignmentService,
  sumLedger,
  UpkeepService,
} from './index.js';

const clock = { now: () => 10 };
const ids = (() => {
  let next = 0;
  return { next: () => `ledger-${next++}` };
})();

function room(id: string, kind: Room['kind'] = 'standard'): Room {
  return {
    id,
    dungeonId: 'dungeon-1',
    kind,
    title: id,
    tier: 1,
    occupants: [],
    mediaId: null,
    x: 0,
    y: 0,
  };
}

function slave(id: string): Slave {
  return {
    id,
    dungeonId: 'dungeon-1',
    roomId: null,
    name: id,
    charm: 50,
    obedience: 50,
    corruption: 0,
    fatigue: 0,
    job: 'idle',
    assignedAt: null,
    stats: {},
  };
}

describe('domain placement and economy', () => {
  it('rejects a second occupant and allows a valid placement', () => {
    const dungeon = createDungeon('dungeon-1', 'Test', 10_000n, [room('r1')]);
    const placement = new RoomPlacementService(createOccupantPolicies());
    const trap = {
      kind: 'trap' as const,
      id: 'trap-1',
      trapId: 'snare',
      armed: true,
      damage: 5,
      cooldownUntilTick: 0,
      delayTicks: 0,
      effect: 'damage' as const,
      magnitude: 5,
      durationTicks: 0,
    };

    placement.place(dungeon, 'r1', trap);
    expect(() => placement.place(dungeon, 'r1', { ...trap, id: 'trap-2' })).toThrow();
    placement.place(dungeon, 'r1', {
      kind: 'monster',
      id: 'monster-1',
      monsterId: 'goblin-guard',
      hp: 20,
      attack: 5,
      effects: [],
    });
    expect(dungeon.rooms.get('r1')?.occupants.map((occupant) => occupant.id)).toEqual([
      'trap-1',
      'monster-1',
    ]);
  });

  it('keeps slave-room occupancy unique when assigning a slave repeatedly', () => {
    const dungeon = createDungeon(
      'dungeon-1',
      'Test',
      10_000n,
      [room('sr1', 'slave_room'), room('sr2', 'slave_room')],
      [slave('s1')],
    );
    const assignment = new SlaveAssignmentService(createOccupantPolicies(), clock);

    assignment.assign(dungeon, 's1', 'sr1');
    assignment.assign(dungeon, 's1', 'sr2');

    expect(dungeon.rooms.get('sr1')?.occupants).toHaveLength(0);
    expect(dungeon.rooms.get('sr2')?.occupants[0]?.kind).toBe('slave');
    expect(dungeon.slaves.get('s1')?.roomId).toBe('sr2');
  });

  it('keeps gold non-negative and the ledger equal to the current balance', () => {
    const dungeon = createDungeon('dungeon-1', 'Test', 50_000n, [room('sr1', 'slave_room')], [
      slave('s1'),
    ]);
    const ledger = new LedgerService(ids, clock);
    const assignment = new SlaveAssignmentService(createOccupantPolicies(), clock);
    assignment.assign(dungeon, 's1', 'sr1');

    const economy = new DayEconomyService(new IncomeCalculator(), new UpkeepService(), ledger);
    for (let day = 0; day < 40; day += 1) {
      economy.resolve(dungeon);
      expect(dungeon.gold).toBeGreaterThanOrEqual(0n);
      expect(sumLedger(dungeon.ledger)).toBe(dungeon.gold);
    }
  });

  it('calculates income by slave duty and discounts upkeep for maintenance workers', () => {
    const slaves = [slave('courtesan'), slave('caretaker'), slave('maintenance')];
    slaves[0]!.job = 'courtesan';
    slaves[1]!.job = 'caretaker';
    slaves[2]!.job = 'maintenance';
    const rooms = [
      room('room-1', 'slave_room'),
      room('room-2', 'slave_room'),
      room('room-3', 'slave_room'),
    ];
    const dungeon = createDungeon('dungeon-1', 'Test', 10_000n, rooms, slaves);
    const assignment = new SlaveAssignmentService(createOccupantPolicies(), clock);
    assignment.assign(dungeon, 'courtesan', 'room-1');
    assignment.assign(dungeon, 'caretaker', 'room-2');
    assignment.assign(dungeon, 'maintenance', 'room-3');

    expect(new IncomeCalculator().calculate(dungeon)).toBe(3_750n);
    expect(new UpkeepService().calculate(dungeon)).toBe(29n);
  });
});
