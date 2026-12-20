import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState } from '../../gameState.js';
import { resolveEndDay } from '../systems/endDay.js';
import { ensureCityState } from '../city/state.js';
import { applyRelationDelta, ensureRelation, getRelation } from './engine.js';
import { SOCIAL_CONTEXTS } from './context.js';
import { SOCIAL_TUNING, socialOdds } from './modifiers.js';
import { SUSPICION_DECAY_PER_DAY, detectSuspicionTierCrossing, relaxAllSuspicion } from './suspicion.js';
import { YOU_CHARACTER_ID } from './types.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

function campaign() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

describe('suspicion : paliers et détente', () => {
  it('une suspicion qui baisse rouvre les paliers : l’incident peut se redéclencher', () => {
    const state = readyState();
    const relation = ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 100, reason: 'test' });
    expect(detectSuspicionTierCrossing(relation)).toMatchObject({ label: 'Incident', escalated: true });
    expect(detectSuspicionTierCrossing(relation)).toBeNull();

    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: -40, reason: 'excuses' });
    expect(relation.suspicion).toBe(60);
    expect(relation.suspicionTierCrossed).toBe(3);

    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 40, reason: 'test' });
    expect(detectSuspicionTierCrossing(relation)).toMatchObject({ label: 'Incident', escalated: true });
  });

  it('une hausse de suspicion ne modifie pas le palier déjà franchi', () => {
    const state = readyState();
    const relation = ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 45, reason: 'test' });
    detectSuspicionTierCrossing(relation);
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 5, reason: 'test' });
    expect(relation.suspicionTierCrossed).toBe(2);
  });

  it('relaxAllSuspicion apaise chaque relation, sans passer sous zéro, et rabaisse les paliers', () => {
    const state = readyState();
    const a = ensureRelation(state, YOU_CHARACTER_ID, 'npc-a');
    const b = ensureRelation(state, YOU_CHARACTER_ID, 'npc-b');
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-a', { dimension: 'suspicion', delta: 66, reason: 'test' });
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-b', { dimension: 'suspicion', delta: 2, reason: 'test' });
    detectSuspicionTierCrossing(a);
    expect(a.suspicionTierCrossed).toBe(3);

    relaxAllSuspicion(state.relations, 1);
    expect(a.suspicion).toBe(66 - SUSPICION_DECAY_PER_DAY);
    expect(a.suspicionTierCrossed).toBe(3);
    expect(b.suspicion).toBe(0);

    relaxAllSuspicion(state.relations, 1);
    expect(a.suspicion).toBe(58);
    expect(a.suspicionTierCrossed).toBe(2);
    expect(() => relaxAllSuspicion(undefined, 1)).not.toThrow();
  });

  it('la résolution d’une journée apaise la suspicion de 4 points, une seule fois', () => {
    const state = campaign();
    ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 50, reason: 'test' });
    resolveEndDay(state);
    expect(getRelation(state, YOU_CHARACTER_ID, 'npc-neela')?.suspicion).toBe(46);
    expect(() => resolveEndDay(state)).toThrow();
    expect(getRelation(state, YOU_CHARACTER_ID, 'npc-neela')?.suspicion).toBe(46);
  });
});

describe('probabilités sociales : plafond global des modificateurs', () => {
  it('limite la pénalité cumulée à −35 points, sans toucher à la valeur brute exposée', () => {
    const state = readyState();
    const hostile = ensureRelation(state, YOU_CHARACTER_ID, 'npc-hostile');
    hostile.suspicion = 100;
    hostile.hostility = 100;
    hostile.fear = 100;
    const odds = socialOdds({ actionId: 'discuss', relation: hostile, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 0 });
    expect(odds.factors.relation).toBeLessThan(-SOCIAL_TUNING.totalCap);
    expect(odds.chance).toBeCloseTo(SOCIAL_TUNING.base.discuss - SOCIAL_TUNING.totalCap, 10);
  });

  it('limite le bonus cumulé à +35 points', () => {
    const state = readyState();
    const friend = ensureRelation(state, YOU_CHARACTER_ID, 'npc-friend');
    friend.affinity = 100; friend.trust = 100; friend.respect = 100; friend.attraction = 100; friend.familiarity = 100;
    const odds = socialOdds({ actionId: 'seduce', relation: friend, context: SOCIAL_CONTEXTS.PRIVATE, attemptsToday: 0 });
    expect(odds.chance).toBeCloseTo(SOCIAL_TUNING.base.seduce! + SOCIAL_TUNING.totalCap, 10);
  });

  it('laisse intacts les modificateurs modestes', () => {
    const state = readyState();
    const relation = ensureRelation(state, YOU_CHARACTER_ID, 'npc-calm');
    relation.trust = 10;
    const odds = socialOdds({ actionId: 'discuss', relation, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 0 });
    expect(odds.chance).toBeCloseTo(0.85 + 10 * SOCIAL_TUNING.weights.trust!, 10);
  });
});
