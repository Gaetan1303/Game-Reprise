import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { ensureRelation, applyRelationDelta, ensureRelations, getRelation, recordEncounter } from './engine.js';
import { detectSuspicionTierCrossing, relaxSuspicion, suspicionTierLabel } from './suspicion.js';
import { normalizeRelationsSnapshot } from './normalize.js';
import { socialOdds } from './modifiers.js';
import { SOCIAL_CONTEXTS, contextForLocation } from './context.js';
import { YOU_CHARACTER_ID } from './types.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

describe('moteur de relations', () => {
  it('crée une relation au premier contact et enregistre la rencontre', () => {
    const state = readyState();
    const relation = recordEncounter(state, YOU_CHARACTER_ID, 'npc-neela', 'Première rencontre dans les rues basses.', () => state.nextId());
    expect(relation.firstMetDay).toBe(state.day);
    expect(relation.encounterCount).toBe(1);
    expect(getRelation(state, YOU_CHARACTER_ID, 'npc-neela')).toBeDefined();
    expect(getRelation(state, 'npc-neela', YOU_CHARACTER_ID)).toBeUndefined();
  });

  it('bornage des dimensions : affinity accepte le négatif, trust jamais', () => {
    const state = readyState();
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'affinity', delta: -150, reason: 'test' });
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'trust', delta: -150, reason: 'test' });
    const relation = getRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    expect(relation?.affinity).toBe(-100);
    expect(relation?.trust).toBe(0);
  });

  it('amorce depuis city.relationships sans réinitialiser les jauges existantes', () => {
    const state = readyState();
    state.city.relationships['npc-neela'] = { knowledge: 40, trust: 25, affinity: 10, suspicion: 5, status: 'acquaintance' };
    state.city.dossiers['npc-neela'] = { id: 'd1', kind: 'character', targetId: 'npc-neela', discoveredDay: 3, source: 'explore' };
    const relation = ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    expect(relation.familiarity).toBe(40);
    expect(relation.trust).toBe(25);
    expect(relation.affinity).toBe(10);
    expect(relation.suspicion).toBe(5);
    expect(relation.firstMetDay).toBe(3);
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'trust', delta: 10, reason: 'test' });
    expect(ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela').trust).toBe(35);
  });

  it('paliers de suspicion : franchissement unique et apaisement', () => {
    const state = readyState();
    const relation = ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 25, reason: 'test' });
    const first = detectSuspicionTierCrossing(relation);
    expect(first?.label).toBe('Intrigué');
    expect(suspicionTierLabel(relation.suspicion)).toBe('Intrigué');
    expect(detectSuspicionTierCrossing(relation)).toBeNull();
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'suspicion', delta: 20, reason: 'test' });
    expect(detectSuspicionTierCrossing(relation)?.label).toBe('Méfiant');
    relaxSuspicion(relation, 5);
    expect(relation.suspicion).toBeLessThan(45);
  });

  it('probabilités sociales : la méfiance pénalise, la confiance aide, bornes respectées', () => {
    const state = readyState();
    const good = ensureRelation(state, YOU_CHARACTER_ID, 'npc-neela');
    good.trust = 80;
    good.familiarity = 60;
    const bad = ensureRelation(state, YOU_CHARACTER_ID, 'npc-olga');
    bad.suspicion = 80;
    bad.hostility = 50;
    const oddsGood = socialOdds({ actionId: 'discuss', relation: good, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 0 });
    const oddsBad = socialOdds({ actionId: 'discuss', relation: bad, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 0 });
    expect(oddsGood.chance).toBeGreaterThan(oddsBad.chance);
    const repeated = socialOdds({ actionId: 'gift', relation: good, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 3 });
    const fresh = socialOdds({ actionId: 'gift', relation: good, context: SOCIAL_CONTEXTS.PUBLIC, attemptsToday: 0 });
    expect(repeated.chance).toBeLessThan(fresh.chance);
    expect(oddsGood.chance).toBeGreaterThanOrEqual(0.05);
    expect(oddsGood.chance).toBeLessThanOrEqual(0.95);
  });

  it('contexte selon le lieu : taverne à l’écart, rue publique, domaine privé', () => {
    expect(contextForLocation('tavern').type).toBe('SEMI_PRIVATE');
    expect(contextForLocation('city-streets').type).toBe('PUBLIC');
    expect(contextForLocation('player-domain').type).toBe('PRIVATE');
    expect(contextForLocation('player-domain').witnesses).toBe(0);
  });

  it('round-trip de sauvegarde : les relations survivent', () => {
    const state = readyState();
    recordEncounter(state, YOU_CHARACTER_ID, 'npc-neela', 'Rencontre test.', () => state.nextId());
    applyRelationDelta(state, YOU_CHARACTER_ID, 'npc-neela', { dimension: 'trust', delta: 30, reason: 'test' });
    const serialized = exportSave(state);
    const restored = restoreSave(state, serialized);
    const restoredRelation = getRelation(restored, YOU_CHARACTER_ID, 'npc-neela');
    expect(restoredRelation?.trust).toBe(30);
    expect(restoredRelation?.encounterCount).toBe(1);
  });

  it('normalise une sauvegarde corrompue sans lever', () => {
    const snapshot = normalizeRelationsSnapshot({
      'bad': { subjectId: '', targetId: '' },
      'a->b': {
        subjectId: 'you', targetId: 'npc-neela', affinity: 900, trust: -5,
        events: [{ id: 'e1', day: 1, minute: 0, type: 'inconnu', description: 'x' }],
      },
    });
    const relation = snapshot['you->npc-neela'];
    expect(relation.affinity).toBe(100);
    expect(relation.trust).toBe(0);
    expect(relation.events).toHaveLength(0);
    expect(ensureRelations({ relations: undefined } as never)).toEqual({});
  });
});
