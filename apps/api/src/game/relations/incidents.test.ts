import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { createDialogueSession, contextOf } from '../dialogue/state.js';
import { ensureRelation } from './engine.js';
import { resolveIncident } from './incidents.js';
import { SOCIAL_CONTEXTS } from './context.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

describe('incidents de dialogue', () => {
  it('un PNJ prudent s’éloigne dans un lieu gardé sans appeler Kaede', () => {
    const state = readyState();
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-cautious'), SOCIAL_CONTEXTS.PUBLIC, 'Témoin', 'cautious');

    expect(result).toMatchObject({ reaction: 'departure', closesDialogue: true, npcLeaves: true });
    expect(result.line).toMatch(/s'éloigne/);
    expect(state.city.history.at(-1)?.message).not.toMatch(/Kaede/);
  });

  it('au village, un témoin reçoit un avertissement sans garde ni expulsion', () => {
    const state = readyState();
    const session = createDialogueSession(state, 'villageoise', 'hameau-des-passeurs', 'Bonjour.');
    const context = contextOf(session);
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-villageoise'), context, 'La Villageoise', 'neutral');

    expect(context.guardsPresent).toBe(false);
    expect(result).toMatchObject({ reaction: 'verbal-warning', closesDialogue: false, npcLeaves: false });
    expect(result.reaction).not.toBe('expulsion');
    expect(state.searchHeat).toBe(0);
  });

  it('un dialogue privé peut se poursuivre après un avertissement et ne déplace personne', () => {
    const state = readyState();
    const session = createDialogueSession(state, 'villageoise', 'private-room', 'Bonjour.');
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-villageoise'), contextOf(session), 'La Villageoise', 'neutral');

    expect(result).toMatchObject({ reaction: 'verbal-warning', closesDialogue: false, npcLeaves: false });
    expect(result.reaction).not.toBe('expulsion');
  });

  it('appelle Kaede pour une dénonciation en lieu gardé sans faire partir le PNJ', () => {
    const state = readyState();
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-dutiful'), SOCIAL_CONTEXTS.PUBLIC, 'Témoin', 'dutiful');

    expect(result).toMatchObject({ reaction: 'guard-call', closesDialogue: true, npcLeaves: false });
    expect(result.line).toMatch(/Kaede/);
    expect(result.line).not.toMatch(/quitter les lieux/);
  });
});
