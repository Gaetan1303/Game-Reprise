import { describe, expect, it } from 'vitest';
import { CITY_CHAOS_MAX_BP, corruptionPhaseOf } from '../../../../../packages/domain/src/city.js';
import { cityEventById } from '../../../../../packages/content/src/index.js';
import { createGameState } from '../state/factory.js';
import { applyChaosDelta, applyCityEffects } from './lifecycle.js';
import { maybeSpawnActionEvent } from './commands.js';
import { ensureCityState } from './state.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  return { state, city: ensureCityState(state) };
}

describe('applyChaosDelta', () => {
  it('clamps, records crossed stages once and keeps the mode in sync', () => {
    const { state, city } = readyState();
    expect(applyChaosDelta(state, city, 2_500)).toBe(2_500);
    expect(city.reachedStages).toEqual(['whispers']);
    // Re-crossing the same stage later never logs it twice.
    applyChaosDelta(state, city, -1_000);
    applyChaosDelta(state, city, 1_000);
    expect(city.history.filter((entry) => entry.type === 'stage')).toHaveLength(1);

    expect(applyChaosDelta(state, city, 50_000)).toBe(CITY_CHAOS_MAX_BP - 2_500);
    expect(city.chaosBp).toBe(CITY_CHAOS_MAX_BP);
    expect(city.mode).toBe('conquest-ready');
    expect(city.reachedStages).toContain('ready');

    applyChaosDelta(state, city, -5_000);
    expect(city.mode).toBe('independent');
  });

  it('is used by the `chaos` event effect', () => {
    const { state, city } = readyState();
    applyCityEffects(state, city, [{ type: 'chaos', deltaBp: 4_100 }], 'test');
    expect(city.chaosBp).toBe(4_100);
    expect(city.reachedStages).toEqual(['whispers', 'influence']);
  });
});

describe('maybeSpawnActionEvent', () => {
  function spawnMany(origin: 'diplomacy' | 'infiltration' | 'corruption' | 'dungeon' | 'other', chaosBp: number, activeSeeds: number) {
    const { state, city } = readyState();
    city.chaosBp = chaosBp;
    city.seeds = Array.from({ length: activeSeeds }, (_, index) => ({ id: `s-${index}`, plantedDay: 0, status: 'active' as const }));
    const seen = new Set<string>();
    for (let day = 1; day <= 400; day += 1) {
      state.day = day;
      city.pendingEvent = null;
      city.lastEventDay = {};
      city.consumedEventIds = [];
      maybeSpawnActionEvent(state, city, origin);
      if (city.pendingEvent !== null) seen.add(city.pendingEvent.definitionId);
    }
    return { seen, phase: corruptionPhaseOf(chaosBp, city.mode) };
  }

  it('only spawns events of the right origin, valid for the current phase and seeds', () => {
    for (const [chaosBp, seeds] of [[0, 0], [2_500, 1], [5_000, 2], [8_500, 3]] as const) {
      for (const origin of ['diplomacy', 'infiltration', 'corruption', 'dungeon', 'other'] as const) {
        const { seen, phase } = spawnMany(origin, chaosBp, seeds);
        for (const id of seen) {
          const event = cityEventById(id)!;
          expect(event.origin, `${id}`).toBe(origin);
          expect(event.phases === undefined || event.phases.includes(phase), `${id} @phase ${phase}`).toBe(true);
          expect(event.minActiveSeeds ?? 0, `${id}`).toBeLessThanOrEqual(seeds);
        }
      }
    }
  });

  it('spawns something over time once the city reacts (phase 2, corruption)', () => {
    const { seen } = spawnMany('corruption', 5_000, 2);
    expect(seen.size).toBeGreaterThan(0);
  });

  it('stays quiet in phase 0 for origins with no calm-city events', () => {
    expect(spawnMany('diplomacy', 0, 0).seen.size).toBe(0);
    expect(spawnMany('dungeon', 0, 0).seen.size).toBe(0);
  });

  it('never overwrites a pending event', () => {
    const { state, city } = readyState();
    city.chaosBp = 5_000;
    city.pendingEvent = { id: 'keep', definitionId: 'walk-nothing', day: 1, minute: 480, status: 'pending' };
    for (let day = 1; day <= 50; day += 1) {
      state.day = day;
      maybeSpawnActionEvent(state, city, 'corruption');
    }
    expect(city.pendingEvent?.id).toBe('keep');
  });
});
