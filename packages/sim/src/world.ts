import type { IdGenerator } from '../../domain/src/ports.js';

export interface Blocked {
  policy: 'soft_pause' | 'hard_pause';
  reason: string;
  sourceId: string;
}

export interface DomainEvent {
  id: string;
  tick: number;
  sequence: number;
  type: string;
  payload: unknown;
}

export type Command =
  | { type: 'ADVANCE'; ticks: number }
  | { type: 'SET_BLOCKED'; blocked: Blocked }
  | { type: 'CLEAR_BLOCKED' }
  | { type: 'EMIT_EVENT'; eventType: string; payload: unknown };

export interface WorldSnapshot {
  tick: number;
  sequence: number;
  blocked: Blocked | null;
  events: DomainEvent[];
}

export class World {
  private currentTick = 0;
  private sequence = 0;
  private currentBlock: Blocked | null = null;
  private readonly eventLog: DomainEvent[] = [];

  constructor(private readonly ids: IdGenerator) {}

  snapshot(): WorldSnapshot {
    return { tick: this.currentTick, sequence: this.sequence, blocked: this.currentBlock, events: this.eventLog.slice() };
  }

  static restore(ids: IdGenerator, snapshot: WorldSnapshot): World {
    if (!Number.isSafeInteger(snapshot.tick) || snapshot.tick < 0 || !Number.isSafeInteger(snapshot.sequence) || snapshot.sequence < 0 || !Array.isArray(snapshot.events)) throw new TypeError('Invalid world state.');
    const world = new World(ids);
    world.currentTick = snapshot.tick;
    world.sequence = snapshot.sequence;
    world.currentBlock = snapshot.blocked;
    world.eventLog.push(...snapshot.events);
    return world;
  }

  get tick(): number {
    return this.currentTick;
  }

  get blocked(): Blocked | null {
    return this.currentBlock;
  }

  get events(): readonly DomainEvent[] {
    return this.eventLog.slice();
  }

  dispatch(command: Command): DomainEvent | undefined {
    switch (command.type) {
      case 'ADVANCE': {
        if (!Number.isSafeInteger(command.ticks) || command.ticks < 0) {
          throw new RangeError('Advance ticks must be a non-negative safe integer');
        }
        const nextTick = this.currentTick + command.ticks;
        if (!Number.isSafeInteger(nextTick)) {
          throw new RangeError('World tick exceeds the safe integer range');
        }
        this.currentTick = nextTick;
        return undefined;
      }
      case 'SET_BLOCKED':
        this.currentBlock = Object.freeze({ ...command.blocked });
        return undefined;
      case 'CLEAR_BLOCKED':
        this.currentBlock = null;
        return undefined;
      case 'EMIT_EVENT': {
        if (command.eventType.length === 0) {
          throw new RangeError('Event type must not be empty');
        }
        const id = this.ids.next();
        if (id.length === 0) {
          throw new RangeError('Generated event id must not be empty');
        }
        const event = Object.freeze({
          id,
          tick: this.currentTick,
          sequence: this.sequence,
          type: command.eventType,
          payload: command.payload,
        });
        this.sequence += 1;
        this.eventLog.push(event);
        return event;
      }
    }
  }
}
