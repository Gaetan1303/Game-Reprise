import type { Rng } from '../../../domain/src/ports.js';

const UINT32_RANGE = 0x1_0000_0000;

export class SeededRandom implements Rng {
  private readonly state: Uint32Array;

  constructor(seed: number) {
    if (!Number.isSafeInteger(seed)) {
      throw new RangeError('Seed must be a safe integer');
    }
    let value = seed >>> 0;
    this.state = new Uint32Array(4);
    for (let index = 0; index < this.state.length; index += 1) {
      value = (value + 0x9e3779b9) >>> 0;
      let mixed = value;
      mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
      mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
      this.state[index] = (mixed ^ (mixed >>> 16)) >>> 0;
    }
  }

  snapshot(): number[] { return Array.from(this.state); }

  static restore(values: number[]): SeededRandom {
    if (values.length !== 4 || values.some(value => !Number.isInteger(value) || value < 0 || value >= UINT32_RANGE) || values.every(value => value === 0)) {
      throw new TypeError('Invalid random state.');
    }
    const rng = new SeededRandom(0);
    rng.state.set(values);
    return rng;
  }

  next(): number {
    const state = this.state;
    const result = Math.imul(this.rotateLeft(Math.imul(state[1]!, 5), 7), 9) >>> 0;
    const shifted = state[1]! << 9;
    state[2] ^= state[0]!;
    state[3] ^= state[1]!;
    state[1] ^= state[2]!;
    state[0] ^= state[3]!;
    state[2] ^= shifted;
    state[3] = this.rotateLeft(state[3]!, 11);
    return result / UINT32_RANGE;
  }

  private rotateLeft(value: number, shift: number): number {
    return (value << shift) | (value >>> (32 - shift));
  }
}
