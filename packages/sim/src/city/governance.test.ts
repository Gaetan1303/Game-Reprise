import { describe, expect, it } from 'vitest';
import {
  applyDirectiveEffects,
  governanceDailyTick,
  cityModeAfterChaos,
  governanceQuote,
} from './governance.js';
import { validateCityAdventureDefinitions } from '../../../content/src/city/adventures.js';
import { planAdventureChoice, adventureChoices } from './adventure.js';
import { cityAdventureById } from '../../../content/src/city/adventures.js';
import type { CityAdventureState, CityRelationship } from '../../../domain/src/city.js';

describe('governance directives', () => {
  it('applies the documented effects of each directive', () => {
    const governance = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };
    const invest = applyDirectiveEffects(governance, 0, 'invest-services');
    expect(invest!.governance.legitimacy).toBe(45);
    const appease = applyDirectiveEffects(governance, 0, 'appease-institutions');
    expect(appease!.governance.resistance).toBe(42);
    const control = applyDirectiveEffects(governance, 3_000, 'tighten-magic-control');
    expect(control!.chaosBpDelta).toBe(500);
  });

  it('rejects unknown directives', () => {
    expect(applyDirectiveEffects({ legitimacy: 40, resistance: 50, lastDirectiveDay: null }, 0, 'nope')).toBeUndefined();
  });

  it('quotes gold and mana costs', () => {
    expect(governanceQuote('invest-services')).toEqual({ gold: 40n, mana: 0 });
    expect(governanceQuote('tighten-magic-control')).toEqual({ gold: 0n, mana: 2 });
  });
});

describe('governanceDailyTick', () => {
  const base = { legitimacy: 40, resistance: 50, lastDirectiveDay: null };

  it('suspends income while contested', () => {
    const result = governanceDailyTick({
      mode: 'contested',
      governance: base,
      stability: 15,
      chaosBp: 10_000,
    });
    expect(result.income).toBe(0n);
  });

  it('transitions to contested when stability collapses', () => {
    const result = governanceDailyTick({
      mode: 'governed',
      governance: { ...base, resistance: 85 },
      stability: 30,
      chaosBp: 10_000,
    });
    expect(result.mode).toBe('contested');
  });

  it('returns to governed once stability recovers', () => {
    const result = governanceDailyTick({
      mode: 'contested',
      governance: { ...base, resistance: 50 },
      stability: 45,
      chaosBp: 10_000,
    });
    expect(result.mode).toBe('governed');
  });

  it('collects governed income scaled by stability', () => {
    const result = governanceDailyTick({
      mode: 'governed',
      governance: base,
      stability: 50,
      chaosBp: 10_000,
    });
    expect(result.income).toBe(10n);
  });
});

describe('cityModeAfterChaos', () => {
  it('marks conquest-ready at 100% and keeps governance modes', () => {
    expect(cityModeAfterChaos(10_000, 'independent')).toBe('conquest-ready');
    expect(cityModeAfterChaos(9_999, 'independent')).toBe('independent');
    expect(cityModeAfterChaos(0, 'governed')).toBe('governed');
    expect(cityModeAfterChaos(0, 'contested')).toBe('contested');
  });
});

describe('adventure graphs', () => {
  it('content validation finds no broken references or unreachable terminals', () => {
    expect(validateCityAdventureDefinitions()).toEqual([]);
  });

  const adventure = cityAdventureById('adventure-isolde')!;
  const initialState: CityAdventureState = {
    adventureId: adventure.id,
    characterId: 'isolde',
    currentNodeId: 'introduction',
    status: 'active',
    visitedNodeIds: ['introduction'],
    resolvedChoiceIds: [],
  };

  it('gates relationship choices until thresholds are met', () => {
    const hub: CityAdventureState = {
      ...initialState,
      currentNodeId: 'hub',
      visitedNodeIds: ['introduction', 'hub'],
    };
    const low: Record<string, CityRelationship> = {
      isolde: { knowledge: 10, trust: 10, affinity: 5, suspicion: 0, status: 'unknown' },
    };
    const choices = adventureChoices(adventure, hub, low);
    const invitation = choices.find((entry) => entry.choice.id === 'invitation')!;
    expect(invitation.enabled).toBe(false);
    const medical = choices.find((entry) => entry.choice.id === 'medical-quest')!;
    expect(medical.enabled).toBe(false);
  });

  it('plans a complete path to romance once thresholds are reachable', () => {
    let state = initialState;
    let current = planAdventureChoice({
      adventure,
      state,
      choiceId: 'be-honest',
      relationships: {},
    });
    expect(current.ok).toBe(true);
    state = current.next!;
    expect(state.currentNodeId).toBe('hub');

    const relationships: Record<string, CityRelationship> = {
      isolde: { knowledge: 10, trust: 0, affinity: 0, suspicion: 0, status: 'unknown' },
    };
    const gains: Array<[string, number, number]> = [
      ['offer-help', 15, 5],
      ['tend-wounded', 10, 10],
      ['deliver-herbs', 10, 10],
    ];
    for (const [choiceId, trust, affinity] of gains) {
      current = planAdventureChoice({ adventure, state, choiceId, relationships });
      expect(current.ok).toBe(true);
      state = current.next!;
      relationships.isolde!.trust += trust;
      relationships.isolde!.affinity += affinity;
    }
    current = planAdventureChoice({ adventure, state, choiceId: 'medical-quest', relationships });
    expect(current.ok).toBe(true);
    state = current.next!;
    relationships.isolde!.trust += 20;
    relationships.isolde!.affinity += 15;
    current = planAdventureChoice({ adventure, state, choiceId: 'invitation', relationships });
    expect(current.ok).toBe(true);
    state = current.next!;
    expect(state.currentNodeId).toBe('invitation');

    current = planAdventureChoice({ adventure, state, choiceId: 'propose-romance', relationships });
    expect(current.ok).toBe(true);
    expect(current.relationshipStatus).toBe('partner');
    expect(current.next!.status).toBe('completed');
  });

  it('lets the NPC refuse: withdrawing ends the adventure without a forced relationship', () => {
    const state: CityAdventureState = { ...initialState, currentNodeId: 'invitation' };
    const plan = planAdventureChoice({
      adventure,
      state,
      choiceId: 'withdraw',
      relationships: {},
    });
    expect(plan.ok).toBe(true);
    expect(plan.next!.status).toBe('declined');
    expect(plan.relationshipStatus).toBe('declined');
  });

  it('refuses transitions on finished adventures', () => {
    const plan = planAdventureChoice({
      adventure,
      state: { ...initialState, status: 'declined' },
      choiceId: 'be-honest',
      relationships: {},
    });
    expect(plan.ok).toBe(false);
  });
});
