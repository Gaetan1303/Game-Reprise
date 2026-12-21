import { describe, expect, it } from 'vitest';
import { SUSPICION_EVENT_DEFINITIONS, suspicionEventsFor } from './suspicionEvents.js';

describe('catalogue des événements de palier de suspicion', () => {
  it('a des identifiants uniques et des poids strictement positifs', () => {
    const ids = SUSPICION_EVENT_DEFINITIONS.map((event) => event.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const event of SUSPICION_EVENT_DEFINITIONS) {
      expect(event.weight).toBeGreaterThan(0);
      expect(event.title.length).toBeGreaterThan(0);
      expect(event.text.length).toBeGreaterThan(0);
    }
  });

  it('couvre chaque palier 1 à 4, avec témoins comme sans témoin (le tirage n’est jamais vide)', () => {
    for (const tier of [1, 2, 3, 4]) {
      expect(suspicionEventsFor(tier, true).length, `palier ${tier} avec témoins`).toBeGreaterThan(0);
      expect(suspicionEventsFor(tier, false).length, `palier ${tier} sans témoin`).toBeGreaterThan(0);
    }
  });

  it('ne propose aucun événement pour le palier 0 ni pour l’incident (palier 5)', () => {
    expect(suspicionEventsFor(0, true)).toHaveLength(0);
    expect(suspicionEventsFor(5, false)).toHaveLength(0);
  });

  it('sépare strictement les événements « avec témoins » et « sans témoin »', () => {
    for (const event of suspicionEventsFor(3, true)) expect(event.visibility).not.toBe('private');
    for (const event of suspicionEventsFor(3, false)) expect(event.visibility).not.toBe('witnessed');
    for (const event of suspicionEventsFor(4, true)) expect(event.visibility).not.toBe('private');
    for (const event of suspicionEventsFor(4, false)) expect(event.visibility).not.toBe('witnessed');
  });

  it('ne touche ni à la jauge de suspicion ni aux ressources, et reste proportionné', () => {
    for (const event of SUSPICION_EVENT_DEFINITIONS) {
      for (const change of event.relation) {
        expect(change.dimension).not.toBe('suspicion');
        expect(Math.abs(change.delta)).toBeLessThanOrEqual(5);
      }
      for (const effect of event.effects) {
        expect(['infamy', 'log']).toContain(effect.type);
        if (effect.type === 'infamy') expect(effect.delta).toBeLessThanOrEqual(2);
      }
      // Les rumeurs (effets de ville) exigent des témoins : jamais en privé.
      if (event.effects.length > 0) expect(event.visibility).toBe('witnessed');
    }
  });

  it('place le nom du PNJ dans chaque narration', () => {
    for (const event of SUSPICION_EVENT_DEFINITIONS) expect(event.text).toContain('{npc}');
  });
});
