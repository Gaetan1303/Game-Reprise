import type { IdGenerator } from './ports.js';

export interface Blocked {
  readonly policy: 'soft_pause' | 'hard_pause';
  readonly reason: string;
  readonly sourceId: string;
}

export interface DomainEvent {
  readonly id: string;
  readonly tick: number;
  readonly sequence: number;
  readonly type: string;
  readonly payload: unknown;
}

export type Command =
  | { readonly type: 'ADVANCE'; readonly ticks: number }
  | { readonly type: 'SET_BLOCKED'; readonly blocked: Blocked }
  | { readonly type: 'CLEAR_BLOCKED' }
  | { readonly type: 'EMIT_EVENT'; readonly eventType: string; readonly payload: unknown };

export class World {
  private currentTick = 0;
  private nextEventSequence = 0;
  private currentBlock: Blocked | null = null;
  private readonly eventLog: DomainEvent[] = [];

  constructor(private readonly idGenerator: IdGenerator) {}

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
      case 'ADVANCE':
        this.advance(command.ticks);
        return undefined;
      case 'SET_BLOCKED':
        this.currentBlock = Object.freeze({ ...command.blocked });
        return undefined;
      case 'CLEAR_BLOCKED':
        this.currentBlock = null;
        return undefined;
      case 'EMIT_EVENT':
        return this.emit(command.eventType, command.payload);
    }
  }

  private advance(ticks: number): void {
    if (!Number.isSafeInteger(ticks) || ticks < 0) {
      throw new RangeError('ADVANCE ticks must be a non-negative safe integer');
    }

    const nextTick = this.currentTick + ticks;
    if (!Number.isSafeInteger(nextTick)) {
      throw new RangeError('World tick exceeded the safe integer range');
    }
    this.currentTick = nextTick;
  }

  private emit(type: string, payload: unknown): DomainEvent {
    if (type.length === 0) {
      throw new RangeError('Event type must not be empty');
    }

    const id = this.idGenerator.next();
    if (id.length === 0) {
      throw new RangeError('Generated event id must not be empty');
    }

    const event = Object.freeze({
      id,
      tick: this.currentTick,
      sequence: this.nextEventSequence,
      type,
      payload,
    });
    this.nextEventSequence += 1;
    this.eventLog.push(event);
    return event;
  }
}
