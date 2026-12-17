import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { consumeDayMinutes } from './state.js';

describe('shared world time costs', () => {
  it('rejects invalid costs without changing time', () => {
    const state = createGameState();
    const before = state.city.minuteOfDay;
    for (const cost of [-1, 0.5, NaN, Infinity]) {
      expect(() => consumeDayMinutes(state, cost, 0)).toThrow();
      expect(state.city.minuteOfDay).toBe(before);
    }
  });
  it('reserves travel time without charging it twice', () => {
    const state = createGameState();
    state.city.minuteOfDay = 1100;
    expect(() => consumeDayMinutes(state, 60, 45)).toThrow();
    expect(state.city.minuteOfDay).toBe(1100);
    consumeDayMinutes(state, 55, 45);
    expect(state.city.minuteOfDay).toBe(1155);
  });
});
