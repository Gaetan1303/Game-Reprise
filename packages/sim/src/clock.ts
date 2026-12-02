export type TimerId = number;
export const MAX_TIMER_CALLBACKS_PER_ADVANCE = 10_000;
export const MAX_SCHEDULED_TIMERS = 100_000;
export const MAX_TIMER_SEARCH_ITERATIONS = 32;

interface Timer {
  id: TimerId;
  at: number;
  sequence: number;
  callback: () => void;
}

export class VirtualClock {
  private currentTime = 0;
  private nextId = 1;
  private nextSequence = 0;
  private readonly timers: Timer[] = [];
  private readonly cancelled = new Set<TimerId>();

  now(): number {
    return this.currentTime;
  }

  schedule(delay: number, callback: () => void): TimerId {
    if (!Number.isSafeInteger(delay) || delay < 0) {
      throw new RangeError('Timer delay must be a non-negative safe integer');
    }
    if (this.timers.length >= MAX_SCHEDULED_TIMERS) {
      throw new RangeError('Scheduled timer limit exceeded');
    }

    const timer: Timer = {
      id: this.nextId++,
      at: this.currentTime + delay,
      sequence: this.nextSequence++,
      callback,
    };
    if (!Number.isSafeInteger(timer.at)) {
      throw new RangeError('Timer exceeds the safe integer range');
    }
    this.insert(timer);
    return timer.id;
  }

  cancel(id: TimerId): void {
    this.cancelled.add(id);
  }

  advance(delta: number): void {
    if (!Number.isSafeInteger(delta) || delta < 0) {
      throw new RangeError('Clock delta must be a non-negative safe integer');
    }
    const target = this.currentTime + delta;
    if (!Number.isSafeInteger(target)) {
      throw new RangeError('Clock exceeds the safe integer range');
    }
    this.currentTime = target;

    let drained = 0;
    for (; drained < MAX_TIMER_CALLBACKS_PER_ADVANCE; drained += 1) {
      if (this.timers.length === 0 || this.timers[0]!.at > this.currentTime) {
        return;
      }
      const timer = this.timers.shift()!;
      if (!this.cancelled.delete(timer.id)) {
        timer.callback();
      }
    }
    if (this.timers.length > 0 && this.timers[0]!.at <= this.currentTime) {
      throw new RangeError('Timer callback limit exceeded');
    }
  }

  private insert(timer: Timer): void {
    let low = 0;
    let high = this.timers.length;
    for (let iteration = 0; low < high; iteration += 1) {
      if (iteration >= MAX_TIMER_SEARCH_ITERATIONS) {
        throw new RangeError('Timer insertion search limit exceeded');
      }
      const middle = Math.floor((low + high) / 2);
      const candidate = this.timers[middle]!;
      if (
        candidate.at < timer.at ||
        (candidate.at === timer.at && candidate.sequence < timer.sequence)
      ) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    this.timers.splice(low, 0, timer);
  }
}
