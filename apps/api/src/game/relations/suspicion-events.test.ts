import { describe, expect, it } from 'vitest';
import { SUSPICION_EVENT_DEFINITIONS } from '../../../../../packages/content/src/index.js';
import { ensureCityState } from '../city/state.js';
import { createGameState } from '../state/factory.js';
import { SOCIAL_CONTEXTS } from './context.js';
import { ensureRelation } from './engine.js';
import { priorIncidentCount } from './incidents.js';
import { normalizeRelationsSnapshot } from './normalize.js';
import { resolveSuspicionTierEvent } from './suspicionEvents.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

const byId = (id: string) => SUSPICION_EVENT_DEFINITIONS.find((event) => event.id === id)!;

describe('événements des paliers de suspicion (1 à 4)', () => {
  it.each([1, 2, 3, 4])('palier %i : tire un événement de ce palier, adapté à la présence de témoins', (tier) => {
    for (const witnesses of [0, 3]) {
      for (let counter = 0; counter < 40; counter += 1) {
        const state = readyState();
        state.city.rngCounter = counter;
        const relation = ensureRelation(state, 'you', 'npc-test');
        const context = { ...SOCIAL_CONTEXTS.PUBLIC, witnesses };
        const result = resolveSuspicionTierEvent(state, relation, context, 'Neela', tier);
        expect(result).not.toBeNull();
        const def = byId(result!.eventId);
        expect(def.tier).toBe(tier);
        expect(def.visibility === 'any' || (def.visibility === 'witnessed') === witnesses > 0).toBe(true);
        expect(result!.line).toContain('Neela');
        expect(result!.line).not.toContain('{npc}');
      }
    }
  });

  it('ne produit rien pour le palier 0, l’incident (palier 5) ou une valeur invalide', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-test');
    for (const tier of [0, 5, 6, -1, 2.5]) {
      expect(resolveSuspicionTierEvent(state, relation, SOCIAL_CONTEXTS.PUBLIC, 'N', tier)).toBeNull();
    }
    expect(state.city.history.filter((entry) => entry.type === 'suspicion-event')).toHaveLength(0);
  });

  it('applique les conséquences relationnelles, journalise la ville et la relation', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-test');
    relation.trust = 30;
    relation.respect = 10;
    // Contexte privé, palier 4 : seul « dernier avertissement » est possible.
    const result = resolveSuspicionTierEvent(state, relation, SOCIAL_CONTEXTS.PRIVATE, 'Neela', 4)!;
    expect(result.eventId).toBe('sus-dernier-avertissement');
    expect(relation.trust).toBe(25);
    expect(relation.respect).toBe(8);
    expect(state.city.history.at(-1)).toMatchObject({ type: 'suspicion-event', message: expect.stringContaining('Neela') });
    expect(relation.events.at(-1)).toMatchObject({ type: 'suspicion' });
    expect(relation.events.at(-1)!.description).toContain('Alarmé');
    expect(priorIncidentCount(relation)).toBe(0); // un événement de palier n'est pas un incident
    expect(state.searchHeat).toBe(0);
  });

  it('une rumeur publique augmente l’infamie de la ville, et la pression de recherche une fois par jour', () => {
    const state = readyState();
    const infamy = state.city.infamy;
    const relation = ensureRelation(state, 'you', 'npc-test');
    const context = { ...SOCIAL_CONTEXTS.PUBLIC, witnesses: 3 };
    let rumors = 0;
    for (let counter = 0; counter < 60 && rumors < 1; counter += 1) {
      state.city.rngCounter = counter;
      const result = resolveSuspicionTierEvent(state, relation, context, 'Neela', 3)!;
      if (result.eventId === 'sus-chuchotements') rumors += 1;
    }
    expect(rumors).toBe(1);
    expect(state.city.infamy).toBe(infamy + 1);
    expect(state.searchHeat).toBe(1);
    expect(state.city.history.some((entry) => entry.type === 'event' && /rumeurs/.test(entry.message))).toBe(true);
  });

  it('est déterministe à état identique et avance le compteur aléatoire de la ville', () => {
    const a = readyState();
    const b = readyState();
    const ra = ensureRelation(a, 'you', 'npc-test');
    const rb = ensureRelation(b, 'you', 'npc-test');
    const first = resolveSuspicionTierEvent(a, ra, SOCIAL_CONTEXTS.PUBLIC, 'N', 2);
    const second = resolveSuspicionTierEvent(b, rb, SOCIAL_CONTEXTS.PUBLIC, 'N', 2);
    expect(first!.eventId).toBe(second!.eventId);
    expect(a.city.rngCounter).toBe(1);
  });

  it('le type d’événement « suspicion » survit à la normalisation des sauvegardes', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-test');
    resolveSuspicionTierEvent(state, relation, SOCIAL_CONTEXTS.PRIVATE, 'N', 2);
    const restored = Object.values(normalizeRelationsSnapshot(JSON.parse(JSON.stringify(state.relations))))[0]!;
    expect(restored.events.some((event) => event.type === 'suspicion')).toBe(true);
  });
});
