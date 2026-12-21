import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { createDialogueSession, contextOf } from '../dialogue/state.js';
import { ensureRelation, recordInteraction } from './engine.js';
import { priorIncidentCount, resolveIncident } from './incidents.js';
import { SOCIAL_CONTEXTS } from './context.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

describe('réactions au seuil de méfiance', () => {
  it('appelle les gardes en public, même après un incident antérieur', () => {
    const state = readyState();
    const relation = ensureRelation(state, 'you', 'npc-a');
    recordInteraction(state, relation, 'incident', 'incident précédent', () => state.nextId());

    expect(priorIncidentCount(relation)).toBe(1);
    expect(resolveIncident(state, relation, SOCIAL_CONTEXTS.PUBLIC, 'A', 'cautious').reaction).toBe('guard-call');
  });

  it('fait attaquer le PNJ en privé ou au village, sans témoin ni récidive', () => {
    const state = readyState();
    const village = contextOf(createDialogueSession(state, 'villageoise', 'hameau-des-passeurs', 'Bonjour.'));
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-b'), village, 'B', 'dutiful').reaction).toBe('attack');
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-c'), SOCIAL_CONTEXTS.PRIVATE, 'C', 'neutral').reaction).toBe('attack');
  });
});
