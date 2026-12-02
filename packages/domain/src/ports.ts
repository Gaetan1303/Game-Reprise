import type { Dungeon, LedgerEntry, Room, Slave } from './models.js';

export interface RoomRepository {
  get(roomId: string): Room | undefined;
  save(room: Room): void;
}

export interface SlaveRepository {
  get(slaveId: string): Slave | undefined;
  save(slave: Slave): void;
}

export interface LedgerRepository {
  append(entry: LedgerEntry): void;
}

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  next(): string;
}

export interface Rng {
  next(): number;
}

export interface EventPublisher {
  publish(type: string, payload: Readonly<Record<string, string | number | boolean>>): void;
}

export interface UnitOfWork {
  run<T>(operation: () => Promise<T>): Promise<T>;
}

export interface DungeonRepository {
  get(dungeonId: string): Dungeon | undefined;
  save(dungeon: Dungeon, expectedVersion: number): void;
}
