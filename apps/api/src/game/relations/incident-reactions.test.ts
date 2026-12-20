import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { createDialogueSession, contextOf } from '../dialogue/state.js';
import { ensureRelation, getRelation, recordInteraction } from './engine.js';
import { INCIDENT_TUNING, priorIncidentCount, resolveIncident } from './incidents.js';
import { normalizeRelationsSnapshot } from './normalize.js';
import { SOCIAL_CONTEXTS } from './context.js';
import type { SocialRelation } from './types.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

/** Simule un incident déjà subi avec ce PNJ (journal relationnel). */
function withPriorIncident(state: ReturnType<typeof readyState>, relation: SocialRelation) {
  recordInteraction(state, relation, 'incident', 'Incident : verbal-warning.', () => state.nextId());
  return relation;
}

describe('réactions d’incident : première fois', () => {
  it('en établissement, le personnel expulse et le PNJ refuse de vous revoir deux jours', () => {
    const state = readyState();
    state.day = 5;
    const relation = ensureRelation(state, 'you', 'npc-barman');
    const result = resolveIncident(state, relation, SOCIAL_CONTEXTS.SEMI_PRIVATE, 'Le Barman', 'neutral');

    expect(result).toMatchObject({ reaction: 'expulsion', closesDialogue: true, npcLeaves: false, expelsPlayer: true });
    expect(relation.lockedUntilDay).toBe(5 + INCIDENT_TUNING.expulsionLockDays);
    expect(state.city.history.at(-1)?.message).toMatch(/reconduire/);
    expect(state.searchHeat).toBe(0);
  });

  it('en public gardé et fréquenté, un passant s’interpose : la confiance baisse, rien n’est verrouillé', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-passante');
    relation.trust = 20;
    const result = resolveIncident(state, relation, SOCIAL_CONTEXTS.PUBLIC, 'La Passante', 'neutral');

    expect(result).toMatchObject({ reaction: 'witness-intervention', closesDialogue: true, npcLeaves: false });
    expect(result.expelsPlayer).toBeUndefined();
    expect(relation.trust).toBe(20 - INCIDENT_TUNING.witnessInterventionTrustLoss);
    expect(relation.lockedUntilDay).toBeNull();
    expect(state.searchHeat).toBe(0);
  });

  it('ne s’interpose pas au village (pas de garde) ni quand il y a trop peu de témoins', () => {
    const state = readyState();
    const village = contextOf(createDialogueSession(state, 'villageoise', 'hameau-des-passeurs', 'Bonjour.'));
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-a'), village, 'A', 'neutral').reaction).toBe('verbal-warning');
    const fewWitnesses = { ...SOCIAL_CONTEXTS.PUBLIC, witnesses: 1 };
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-b'), fewWitnesses, 'B', 'neutral').reaction).toBe('verbal-warning');
  });

  it('un contexte privé ne produit ni expulsion ni intervention', () => {
    const state = readyState();
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-c'), SOCIAL_CONTEXTS.PRIVATE, 'C', 'neutral');
    expect(result.reaction).toBe('verbal-warning');
  });
});

describe('réactions d’incident : récidive', () => {
  it('compte les incidents du journal relationnel', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-d');
    expect(priorIncidentCount(relation)).toBe(0);
    withPriorIncident(state, relation);
    expect(priorIncidentCount(relation)).toBe(1);
  });

  it('sans témoin, le PNJ refuse de poursuivre et se ferme pour le reste de la journée', () => {
    const state = readyState();
    state.day = 3;
    const relation = withPriorIncident(state, ensureRelation(state, 'you', 'npc-e'));
    const result = resolveIncident(state, relation, SOCIAL_CONTEXTS.PRIVATE, 'E', 'neutral');

    expect(result).toMatchObject({ reaction: 'refusal', closesDialogue: true, npcLeaves: false });
    expect(relation.lockedUntilDay).toBe(3 + INCIDENT_TUNING.refusalLockDays);
    expect(state.searchHeat).toBe(0);
  });

  it('devant du monde, le quartier se méfie : pression de recherche +1, plafonnée à 4', () => {
    const state = readyState();
    const relation = withPriorIncident(state, ensureRelation(state, 'you', 'npc-f'));
    const first = resolveIncident(state, relation, SOCIAL_CONTEXTS.PUBLIC, 'F', 'neutral');
    expect(first).toMatchObject({ reaction: 'territorial-pressure', closesDialogue: true });
    expect(state.searchHeat).toBe(INCIDENT_TUNING.territorialPressureHeat);

    state.searchHeat = 4;
    resolveIncident(state, relation, SOCIAL_CONTEXTS.SEMI_PRIVATE, 'F', 'neutral');
    expect(state.searchHeat).toBe(4);
  });

  it('la récidive d’un PNJ prudent ou dénonciateur suit toujours son tempérament', () => {
    const state = readyState();
    const cautious = withPriorIncident(state, ensureRelation(state, 'you', 'npc-g'));
    expect(resolveIncident(state, cautious, SOCIAL_CONTEXTS.PUBLIC, 'G', 'cautious').reaction).toBe('departure');
    const dutiful = withPriorIncident(state, ensureRelation(state, 'you', 'npc-h'));
    expect(resolveIncident(state, dutiful, SOCIAL_CONTEXTS.PUBLIC, 'H', 'dutiful').reaction).toBe('guard-call');
  });

  it('un verrou existant n’est jamais raccourci', () => {
    const state = readyState();
    state.day = 2;
    const relation = ensureRelation(state, 'you', 'npc-i');
    relation.lockedUntilDay = 9;
    resolveIncident(state, relation, SOCIAL_CONTEXTS.SEMI_PRIVATE, 'I', 'neutral');
    expect(relation.lockedUntilDay).toBe(9);
  });
});

describe('verrou de conversation : persistance', () => {
  it('lockedUntilDay survit à la normalisation des sauvegardes', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-j');
    relation.lockedUntilDay = 7;
    const restored = normalizeRelationsSnapshot(JSON.parse(JSON.stringify(state.relations)));
    expect(restored['you->npc-j']?.lockedUntilDay ?? Object.values(restored)[0]?.lockedUntilDay).toBe(7);
  });

  it('une ancienne sauvegarde ou une valeur invalide donne « aucun verrou »', () => {
    const state = readyState();
    ensureRelation(state, 'you', 'npc-k');
    const raw = JSON.parse(JSON.stringify(state.relations)) as Record<string, Record<string, unknown>>;
    const [key] = Object.keys(raw);
    delete raw[key!]!.lockedUntilDay;
    expect(Object.values(normalizeRelationsSnapshot(raw))[0]?.lockedUntilDay).toBeNull();
    raw[key!]!.lockedUntilDay = 'demain';
    expect(Object.values(normalizeRelationsSnapshot(raw))[0]?.lockedUntilDay).toBeNull();
    raw[key!]!.lockedUntilDay = -3;
    expect(Object.values(normalizeRelationsSnapshot(raw))[0]?.lockedUntilDay).toBeNull();
  });

  it('getRelation retrouve le verrou posé par un incident', () => {
    const state = readyState();
    resolveIncident(state, ensureRelation(state, 'you', 'npc-l'), SOCIAL_CONTEXTS.SEMI_PRIVATE, 'L', 'neutral');
    expect(getRelation(state, 'you', 'npc-l')?.lockedUntilDay).toBe(state.day + INCIDENT_TUNING.expulsionLockDays);
  });
});
