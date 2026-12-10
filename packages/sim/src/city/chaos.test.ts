import { describe, expect, it } from 'vitest';
import {
  cityTick,
  chaosForecast,
  resistanceBp,
  purificationChance,
  activeSeedCount,
} from './chaos.js';
import { cityStageOf } from '../../../domain/src/city.js';
import type { CitySeedState } from '../../../domain/src/city.js';

function seeds(count: number, plantedDay = 1, status: 'active' | 'dormant' = 'active'): CitySeedState[] {
  return Array.from({ length: count }, (_, index) => ({ id: `seed-${index}`, plantedDay, status }));
}

const rngAlwaysAbove = () => 0.999;

describe('cityStageOf', () => {
  it('maps chaos basis points to the six stages', () => {
    expect(cityStageOf(0)).toBe('healthy');
    expect(cityStageOf(1_999)).toBe('healthy');
    expect(cityStageOf(2_000)).toBe('whispers');
    expect(cityStageOf(4_000)).toBe('influence');
    expect(cityStageOf(6_000)).toBe('unstable');
    expect(cityStageOf(8_000)).toBe('collapse');
    expect(cityStageOf(10_000)).toBe('ready');
    expect(cityStageOf(10_001)).toBe('ready');
  });
});

describe('cityTick', () => {
  it('matches the reference example: 3 active seeds yield +2.45 before reactions', () => {
    const result = cityTick({
      chaosBp: 1_500,
      defense: 40,
      religion: 50,
      infamy: 20,
      seeds: seeds(3),
      day: 2,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(result.productionBp).toBe(600);
    expect(result.resistanceBp).toBe(355);
    expect(result.chaosBp).toBe(1_745);
  });

  it('does not produce from a seed planted the same day', () => {
    const result = cityTick({
      chaosBp: 0,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: seeds(1, 3, 'dormant'),
      day: 3,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(result.productionBp).toBe(0);
    expect(result.seeds[0]!.status).toBe('dormant');
  });

  it('activates dormant seeds planted on an earlier day', () => {
    const result = cityTick({
      chaosBp: 0,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: seeds(1, 3, 'dormant'),
      day: 4,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(result.seeds[0]!.status).toBe('active');
    expect(result.productionBp).toBe(200);
  });

  it('clamps chaos at 100% and keeps resistance active without seeds', () => {
    const result = cityTick({
      chaosBp: 9_950,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: seeds(5),
      day: 5,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(result.chaosBp).toBe(10_000);
    expect(result.resistanceBp).toBe(resistanceBp(40, 50, 0));
    const decay = cityTick({
      chaosBp: 9_950,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: [],
      day: 5,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(decay.chaosBp).toBe(9_950 - resistanceBp(40, 50, 0));
  });

  it('purifies at most one seed per day and the purified seed stops producing', () => {
    const purify = () => 0;
    const result = cityTick({
      chaosBp: 6_000,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: seeds(3),
      day: 4,
      infamyIncidentToday: false,
      rng: purify,
    });
    expect(activeSeedCount(result.seeds)).toBe(2);
    expect(result.purifiedSeedId).toBe('seed-0');
    const next = cityTick({
      chaosBp: result.chaosBp,
      defense: result.defense,
      religion: result.religion,
      infamy: result.infamy,
      seeds: result.seeds,
      day: 5,
      infamyIncidentToday: false,
      rng: purify,
    });
    expect(activeSeedCount(next.seeds)).toBe(1);
  });

  it('grows defense with infamy and religion with chaos, else decays toward base', () => {
    const high = cityTick({
      chaosBp: 3_000,
      defense: 50,
      religion: 60,
      infamy: 30,
      seeds: [],
      day: 4,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(high.defense).toBe(52);
    expect(high.religion).toBe(62);
    const low = cityTick({
      chaosBp: 0,
      defense: 50,
      religion: 60,
      infamy: 0,
      seeds: [],
      day: 4,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(low.defense).toBe(49);
    expect(low.religion).toBe(59);
    const atBase = cityTick({
      chaosBp: 0,
      defense: 40,
      religion: 50,
      infamy: 0,
      seeds: [],
      day: 4,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(atBase.defense).toBe(40);
    expect(atBase.religion).toBe(50);
  });

  it('decays infamy only on days without incidents', () => {
    const quiet = cityTick({
      chaosBp: 0,
      defense: 40,
      religion: 50,
      infamy: 10,
      seeds: [],
      day: 4,
      infamyIncidentToday: false,
      rng: rngAlwaysAbove,
    });
    expect(quiet.infamy).toBe(8);
    const noisy = cityTick({
      chaosBp: 0,
      defense: 40,
      religion: 50,
      infamy: 10,
      seeds: [],
      day: 4,
      infamyIncidentToday: true,
      rng: rngAlwaysAbove,
    });
    expect(noisy.infamy).toBe(10);
  });

  it('never lets chaos drop below zero', () => {
    const result = cityTick({
      chaosBp: 100,
      defense: 100,
      religion: 100,
      infamy: 100,
      seeds: [],
      day: 4,
      infamyIncidentToday: true,
      rng: rngAlwaysAbove,
    });
    expect(result.chaosBp).toBe(0);
  });
});

describe('chaosForecast', () => {
  it('reports production, resistance and net in points', () => {
    const forecast = chaosForecast(seeds(3), 40, 50, 20);
    expect(forecast.production).toBe(6);
    expect(forecast.resistance).toBe(3.55);
    expect(forecast.net).toBe(2.45);
  });
});

describe('purificationChance', () => {
  it('stays within its bounds', () => {
    expect(purificationChance(0, 0)).toBeCloseTo(0.10);
    expect(purificationChance(100, 100)).toBeLessThanOrEqual(0.45);
    expect(purificationChance(100, 100)).toBeGreaterThan(0.10);
  });
});
