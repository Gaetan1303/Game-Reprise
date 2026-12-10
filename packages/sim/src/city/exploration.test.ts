import { describe, expect, it } from 'vitest';
import {
  exploreCategoryWeights,
  drawCategory,
  drawEvent,
  isEventEligible,
  theftSuccessChance,
  guardExplainChance,
  guardFine,
  guardOutcome,
} from './exploration.js';
import { CITY_EVENT_DEFINITIONS, CITY_NOTHING_EVENT } from '../../../content/src/city/events.js';

describe('exploreCategoryWeights', () => {
  it('raises guard pressure with infamy and defense', () => {
    const base = exploreCategoryWeights({ day: 1, infamy: 0, defense: 40, chaosPoints: 0 });
    expect(base.guard).toBe(10 + 0 + 4);
    const pressured = exploreCategoryWeights({ day: 1, infamy: 50, defense: 40, chaosPoints: 0 });
    expect(pressured.guard).toBe(10 + 10 + 4);
  });

  it('raises rare finds with chaos', () => {
    const weights = exploreCategoryWeights({ day: 1, infamy: 0, defense: 0, chaosPoints: 40 });
    expect(weights.rare).toBe(5 + 2);
  });
});

describe('drawCategory', () => {
  it('falls back to nothing when every other weight is zero', () => {
    const weights = exploreCategoryWeights({ day: 1, infamy: 0, defense: 0, chaosPoints: 0 });
    for (const key of Object.keys(weights) as Array<keyof typeof weights>) {
      if (key !== 'nothing') weights[key] = 0;
    }
    expect(drawCategory(weights, () => 0.5)).toBe('nothing');
  });

  it('is deterministic for a given rng sequence', () => {
    const weights = exploreCategoryWeights({ day: 1, infamy: 10, defense: 30, chaosPoints: 25 });
    expect(drawCategory(weights, () => 0)).toBe(drawCategory(weights, () => 0));
  });
});

describe('drawEvent', () => {
  it('picks among sorted eligible events', () => {
    const event = drawEvent(CITY_EVENT_DEFINITIONS.filter((item) => item.category === 'guard'), () => 0);
    expect(event).toBeDefined();
    expect(event!.category).toBe('guard');
  });

  it('returns undefined for an empty pool', () => {
    expect(drawEvent([], () => 0)).toBeUndefined();
  });
});

describe('isEventEligible', () => {
  const context = {
    consumedEventIds: new Set<string>(),
    lastEventDay: {} as Record<string, number>,
    day: 5,
    discoverableTargetIds: new Set(['isolde']),
  };

  it('excludes consumed unique events', () => {
    const rare = CITY_EVENT_DEFINITIONS.find((event) => event.id === 'rare-relic-offer')!;
    expect(isEventEligible(rare, context)).toBe(true);
    expect(
      isEventEligible(rare, { ...context, consumedEventIds: new Set(['rare-relic-offer']) }),
    ).toBe(false);
  });

  it('keeps discovery-exhausted events only through their fallback choice', () => {
    const lead = CITY_EVENT_DEFINITIONS.find((event) => event.id === 'lead-physician')!;
    expect(isEventEligible(lead, context)).toBe(true);
    expect(isEventEligible(lead, { ...context, discoverableTargetIds: new Set() })).toBe(true);
    const leadChoices = lead.choices;
    expect(leadChoices.some((choice) => choice.effects.some((effect) => effect.type === 'discover'))).toBe(true);
  });

  it('keeps nothing always available', () => {
    expect(isEventEligible(CITY_NOTHING_EVENT, context)).toBe(true);
  });
});

describe('abstract rolls', () => {
  it('theft chance pivots at stat 5 and clamps to 10..90', () => {
    expect(theftSuccessChance(5, 0, 0)).toBe(50);
    expect(theftSuccessChance(10, 0, 0)).toBe(70);
    expect(theftSuccessChance(1, 100, 100)).toBe(10);
    expect(theftSuccessChance(20, 0, 0)).toBe(90);
  });

  it('guard dialogue chance pivots at diplomacy 5', () => {
    expect(guardExplainChance(5, 0)).toBe(65);
    expect(guardExplainChance(10, 40)).toBe(65 + 20 - 20);
  });

  it('guard fine scales with infamy', () => {
    expect(guardFine(0)).toBe(20);
    expect(guardFine(50)).toBe(30);
  });

  it('accepting the sanction always closes the day without payment', () => {
    const outcome = guardOutcome('accept', { espionage: 5, diplomacy: 5 }, 0, 0, () => 0);
    expect(outcome.released).toBe(true);
    expect(outcome.sanction).toBe(true);
    expect(outcome.paid).toBe(0);
    expect(outcome.infamyDelta).toBe(5);
  });

  it('cannot pay without gold', () => {
    const outcome = guardOutcome('pay', { espionage: 5, diplomacy: 5 }, 0, 5, () => 0);
    expect(outcome.released).toBe(false);
    expect(outcome.paid).toBe(0);
  });
});
