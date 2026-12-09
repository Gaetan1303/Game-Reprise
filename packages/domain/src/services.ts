import type {
  Dungeon,
  LedgerEntry,
  Occupant,
  OccupantKind,
  Room,
  RoomTier,
  SlaveJob,
  Slave,
} from './models.js';
import type { Clock, IdGenerator } from './ports.js';
import { OccupantPolicyRegistry } from './occupants.js';

export class RoomPlacementService {
  constructor(private readonly policies: OccupantPolicyRegistry) {}

  place(
    dungeon: Dungeon,
    roomId: string,
    occupant: Exclude<Occupant, { kind: 'slave' }>,
  ): void {
    const room = this.requireRoom(dungeon, roomId);
    const policy = this.policies.get(occupant.kind);
    if (!policy.canPlace(room, dungeon)) {
      throw new Error(`Cannot place ${occupant.kind} in room ${roomId}`);
    }
    room.occupants.push(occupant);
    dungeon.version += 1;
  }

  remove(dungeon: Dungeon, roomId: string): Occupant[] {
    const room = this.requireRoom(dungeon, roomId);
    if (room.occupants.length === 0) {
      throw new Error(`Room ${roomId} is empty`);
    }
    const occupants = room.occupants.splice(0);
    for (const occupant of occupants) {
      if (occupant.kind !== 'slave') {
        continue;
      }
      const slave = dungeon.slaves.get(occupant.slaveId);
      if (slave !== undefined) {
        slave.roomId = null;
        slave.assignedAt = null;
      }
    }
    dungeon.version += 1;
    return occupants;
  }

  private requireRoom(dungeon: Dungeon, roomId: string): Room {
    const room = dungeon.rooms.get(roomId);
    if (room === undefined) {
      throw new Error(`Room ${roomId} does not exist in dungeon ${dungeon.id}`);
    }
    return room;
  }
}

export class LedgerService {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  apply(dungeon: Dungeon, delta: bigint, reason: string): LedgerEntry {
    const nextGold = dungeon.gold + delta;
    if (nextGold < 0n) {
      throw new RangeError('A ledger operation cannot make gold negative');
    }

    const entry: LedgerEntry = {
      id: this.ids.next(),
      dungeonId: dungeon.id,
      delta,
      reason,
      at: this.clock.now(),
    };
    dungeon.ledger.push(entry);
    dungeon.gold = nextGold;
    dungeon.version += 1;
    return entry;
  }
}

export class IncomeCalculator {
  calculate(dungeon: Dungeon): bigint {
    let income = 0n;
    for (const slave of dungeon.slaves.values()) {
      if (slave.roomId === null) {
        continue;
      }
      const room = dungeon.rooms.get(slave.roomId);
      if (room?.kind !== 'slave_room' || !room.occupants.some((occupant) => occupant.kind === 'slave')) {
        continue;
      }
      const gross =
        slave.job === 'courtesan'
          ? 1_000n + BigInt(slave.charm) * 25n + BigInt(slave.obedience) * 10n
          : slave.job === 'caretaker'
            ? 500n + BigInt(slave.obedience) * 10n
            : 0n;
      income += (gross * BigInt(100 - slave.fatigue)) / 100n;
    }
    return income;
  }
}

export class UpkeepService {
  calculate(dungeon: Dungeon): bigint {
    let upkeep = 30n;
    for (const room of dungeon.rooms.values()) {
      upkeep += BigInt(room.tier) * 8n;
      for (const occupant of room.occupants) {
        if (occupant.kind === 'trap') {
          upkeep += 15n;
        } else if (occupant.kind === 'monster') {
          upkeep += 25n;
        }
      }
    }
    const maintenanceWorkers = [...dungeon.slaves.values()].filter(
      (slave) =>
        slave.job === 'maintenance' &&
        slave.roomId !== null &&
        dungeon.rooms.get(slave.roomId)?.occupants.some(
          (occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id,
        ),
    ).length;
    return upkeep > BigInt(maintenanceWorkers) * 25n
      ? upkeep - BigInt(maintenanceWorkers) * 25n
      : 0n;
  }
}

export class UpgradeService {
  constructor(private readonly ledger: LedgerService) {}

  upgrade(dungeon: Dungeon, key: string): RoomTier {
    const currentTier = dungeon.upgrades.get(key) ?? 0;
    if (currentTier >= 3) {
      throw new Error(`Upgrade ${key} is already at maximum tier`);
    }

    const nextTier: RoomTier = currentTier === 0 ? 1 : currentTier === 1 ? 2 : 3;
    const cost = BigInt(nextTier * nextTier) * 1_000n;
    this.ledger.apply(dungeon, -cost, `upgrade:${key}:${nextTier}`);
    dungeon.upgrades.set(key, nextTier);
    return nextTier;
  }
}

export class SlaveAssignmentService {
  constructor(
    private readonly policies: OccupantPolicyRegistry,
    private readonly clock: Clock,
  ) {}

  assign(dungeon: Dungeon, slaveId: string, roomId: string): void {
    const slave = this.requireSlave(dungeon, slaveId);
    const room = dungeon.rooms.get(roomId);
    if (room === undefined) {
      throw new Error(`Room ${roomId} does not exist in dungeon ${dungeon.id}`);
    }
    if (
      slave.roomId === roomId &&
      room.occupants.some((occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id)
    ) {
      return;
    }

    const occupant: Occupant = { kind: 'slave', id: slave.id, slaveId: slave.id };
    if (!this.policies.get('slave').canPlace(room, dungeon)) {
      throw new Error('A slave can only be assigned to an empty slave_room');
    }
    if (slave.roomId !== null) {
      const previousRoom = dungeon.rooms.get(slave.roomId);
      if (previousRoom !== undefined) {
        previousRoom.occupants = previousRoom.occupants.filter(
          (occupant) => occupant.kind !== 'slave' || occupant.slaveId !== slave.id,
        );
      }
    }

    room.occupants.push(occupant);
    slave.roomId = room.id;
    slave.assignedAt = this.clock.now();
    dungeon.version += 1;
  }

  unassign(dungeon: Dungeon, slaveId: string): void {
    const slave = this.requireSlave(dungeon, slaveId);
    if (slave.roomId === null) {
      return;
    }
    const room = dungeon.rooms.get(slave.roomId);
    if (room !== undefined) {
      room.occupants = room.occupants.filter(
        (occupant) => occupant.kind !== 'slave' || occupant.slaveId !== slave.id,
      );
    }
    slave.roomId = null;
    slave.assignedAt = null;
    dungeon.version += 1;
  }

  private requireSlave(dungeon: Dungeon, slaveId: string): Slave {
    const slave = dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error(`Slave ${slaveId} does not exist in dungeon ${dungeon.id}`);
    }
    return slave;
  }
}

export class SlaveJobService {
  assign(dungeon: Dungeon, slaveId: string, job: SlaveJob): void {
    const slave = dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error(`Slave ${slaveId} does not exist in dungeon ${dungeon.id}`);
    }
    if (slave.job === job) {
      return;
    }
    slave.job = job;
    slave.assignedAt = null;
    // La tâche en cours était liée à l'ancien métier : elle perd tout effet.
    slave.task = null;
    dungeon.version += 1;
  }
}

export class TrainingService {
  constructor(private readonly ledger: LedgerService) {}

  train(dungeon: Dungeon, slaveId: string, stat: 'charm' | 'obedience' | 'corruption'): void {
    const slave = dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error(`Slave ${slaveId} does not exist in dungeon ${dungeon.id}`);
    }
    const cost = 500n;
    this.ledger.apply(dungeon, -cost, `training:${slaveId}:${stat}`);
    slave[stat] += 1;
    slave.fatigue = Math.min(100, slave.fatigue + 10);
  }
}

export class DayEconomyService {
  constructor(
    private readonly income: IncomeCalculator,
    private readonly upkeep: UpkeepService,
    private readonly ledger: LedgerService,
  ) {}

  resolve(
    dungeon: Dungeon,
    upkeepDiscountPercent = 0,
  ): { income: bigint; upkeep: bigint; upkeepPaid: bigint; upkeepShortfall: bigint; balance: bigint } {
    if (!Number.isInteger(upkeepDiscountPercent) || upkeepDiscountPercent < 0 || upkeepDiscountPercent > 100) {
      throw new RangeError('Upkeep discount must be an integer percentage between 0 and 100');
    }
    const income = this.income.calculate(dungeon);
    const rawUpkeep = this.upkeep.calculate(dungeon);
    const upkeep = (rawUpkeep * BigInt(100 - upkeepDiscountPercent)) / 100n;
    const available = dungeon.gold + income;
    const upkeepPaid = available < upkeep ? available : upkeep;

    this.ledger.apply(dungeon, income, 'daily-income');
    if (upkeepPaid > 0n) {
      this.ledger.apply(dungeon, -upkeepPaid, 'daily-upkeep');
    }
    for (const slave of dungeon.slaves.values()) {
      slave.fatigue = Math.max(0, slave.fatigue - 10);
    }
    return {
      income,
      upkeep,
      upkeepPaid,
      upkeepShortfall: upkeep - upkeepPaid,
      balance: dungeon.gold,
    };
  }
}

export function sumLedger(entries: readonly LedgerEntry[]): bigint {
  return entries.reduce((total, entry) => total + entry.delta, 0n);
}

export function isOccupantKind(value: string): value is OccupantKind {
  return value === 'trap' || value === 'monster' || value === 'slave';
}
