import { describe, expect, it } from 'vitest';
import { corruptionPhaseOf, type CityEventOrigin, type CorruptionPhase } from '../../../domain/src/city.js';
import {
  CITY_EVENT_DEFINITIONS,
  cityEventsForOrigin,
  cityEventsInCategory,
} from '../../../content/src/city/events.js';
import { ACTION_EVENT_DEFINITIONS } from '../../../content/src/city/actionEvents.js';
import { actionEventChance, drawActionEvent } from './corruption.js';
import { exploreCategoryWeights, isEventEligible, type EligibilityContext } from './exploration.js';

const ACTION_ORIGINS = ['diplomacy', 'infiltration', 'corruption', 'dungeon', 'other'] as const;
const PHASES: readonly CorruptionPhase[] = [0, 1, 2, 3];

function context(phase: CorruptionPhase, activeSeeds = 3): EligibilityContext & { phase: CorruptionPhase } {
  return {
    consumedEventIds: new Set(),
    lastEventDay: {},
    day: 10,
    discoverableTargetIds: new Set(),
    phase,
    activeSeeds,
  };
}

describe('corruptionPhaseOf', () => {
  it('maps chaos to the four narrative phases', () => {
    expect(corruptionPhaseOf(0)).toBe(0);
    expect(corruptionPhaseOf(1_999)).toBe(0);
    expect(corruptionPhaseOf(2_000)).toBe(1);
    expect(corruptionPhaseOf(3_999)).toBe(1);
    expect(corruptionPhaseOf(4_000)).toBe(2);
    expect(corruptionPhaseOf(7_999)).toBe(2);
    expect(corruptionPhaseOf(8_000)).toBe(3);
    expect(corruptionPhaseOf(10_000)).toBe(3);
  });

  it('treats a conquered city as phase 3 whatever its chaos', () => {
    expect(corruptionPhaseOf(0, 'governed')).toBe(3);
    expect(corruptionPhaseOf(3_000, 'contested')).toBe(3);
    expect(corruptionPhaseOf(10_000, 'conquest-ready')).toBe(3);
    expect(corruptionPhaseOf(3_000, 'independent')).toBe(1);
  });
});

describe('action event content', () => {
  it('has unique ids across the whole catalogue', () => {
    const ids = CITY_EVENT_DEFINITIONS.map((event) => event.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every action origin at least one event in every phase it can fire in', () => {
    for (const origin of ACTION_ORIGINS) {
      for (const phase of PHASES) {
        if (actionEventChance(origin, phase) === 0) continue;
        const pool = cityEventsForOrigin(origin).filter((event) =>
          isEventEligible(event, context(phase)),
        );
        expect(pool.length, `${origin} / phase ${phase}`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps action events out of the exploration draw', () => {
    const exploreWeights = exploreCategoryWeights({ day: 1, infamy: 0, defense: 40, chaosPoints: 50 });
    expect(exploreWeights.action).toBe(0);
    const triggered = ACTION_EVENT_DEFINITIONS.filter((event) => event.origin !== undefined);
    expect(triggered.length).toBeGreaterThan(0);
    expect(triggered.every((event) => event.category === 'action')).toBe(true);
    expect(cityEventsForOrigin('explore').some((event) => event.category === 'action')).toBe(false);
  });

  it('only uses valid phases and positive weights', () => {
    for (const event of CITY_EVENT_DEFINITIONS) {
      expect(event.weight).toBeGreaterThan(0);
      for (const phase of event.phases ?? []) expect(PHASES).toContain(phase);
      expect(event.choices.length).toBeGreaterThan(0);
    }
  });

  it('adds phase-gated events to exploration categories', () => {
    const gated = cityEventsInCategory('npc').filter((event) => event.phases !== undefined);
    expect(gated.length).toBeGreaterThan(0);
  });
});

describe('isEventEligible phase gating', () => {
  const doubt = CITY_EVENT_DEFINITIONS.find((event) => event.id === 'dip-foi-vacillante')!;
  const imitators = CITY_EVENT_DEFINITIONS.find((event) => event.id === 'walk-habitants-imitateurs')!;

  it('only offers an event inside its phases', () => {
    expect(isEventEligible(doubt, context(0))).toBe(false);
    expect(isEventEligible(doubt, context(1))).toBe(true);
    expect(isEventEligible(doubt, context(2))).toBe(true);
    expect(isEventEligible(doubt, context(3))).toBe(false);
  });

  it('requires active seeds when the event asks for them', () => {
    expect(isEventEligible(imitators, context(2, 0))).toBe(false);
    expect(isEventEligible(imitators, context(2, 1))).toBe(true);
  });

  it('skips gating when the context carries no phase (legacy callers)', () => {
    const legacy: EligibilityContext = {
      consumedEventIds: new Set(),
      lastEventDay: {},
      day: 10,
      discoverableTargetIds: new Set(),
    };
    expect(isEventEligible(doubt, legacy)).toBe(true);
  });
});

describe('drawActionEvent', () => {
  const alwaysTrigger = (() => {
    const values = [0, 0];
    return () => values.shift() ?? 0;
  });

  it('stays quiet when the chance roll fails', () => {
    const rolls = [0.99, 0.2];
    const rng = () => rolls.shift() ?? 0;
    expect(drawActionEvent('diplomacy', context(1), rng)).toBeUndefined();
  });

  it('returns an event of the right origin and phase', () => {
    for (const origin of ACTION_ORIGINS) {
      for (const phase of PHASES) {
        const event = drawActionEvent(origin, context(phase), alwaysTrigger());
        if (event === undefined) continue;
        expect(event.origin).toBe(origin satisfies CityEventOrigin);
        expect(event.phases === undefined || event.phases.includes(phase)).toBe(true);
      }
    }
  });

  it('is deterministic for the same rolls', () => {
    const make = () => {
      const rolls = [0.1, 0.5];
      return () => rolls.shift() ?? 0;
    };
    expect(drawActionEvent('corruption', context(2), make())?.id).toBe(
      drawActionEvent('corruption', context(2), make())?.id,
    );
  });

  it('never repeats a consumed unique event', () => {
    const ctx = { ...context(0), consumedEventIds: new Set(['cor-premier-murmure']) };
    const event = drawActionEvent('corruption', ctx, alwaysTrigger());
    expect(event?.id).not.toBe('cor-premier-murmure');
  });

  it('makes the city react more as corruption grows', () => {
    for (const origin of ACTION_ORIGINS) {
      expect(actionEventChance(origin, 1)).toBeGreaterThanOrEqual(actionEventChance(origin, 0));
      expect(actionEventChance(origin, 2)).toBeGreaterThanOrEqual(actionEventChance(origin, 1));
    }
  });
});
