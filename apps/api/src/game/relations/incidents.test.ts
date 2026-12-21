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

describe('incident à 100 de méfiance', () => {
  it('appelle les gardes dans un lieu public gardé, sans dépendre du tempérament', () => {
    const state = readyState();
    const result = resolveIncident(state, ensureRelation(state, 'you', 'npc-cautious'), SOCIAL_CONTEXTS.PUBLIC, 'Témoin', 'cautious');

    expect(result).toMatchObject({ reaction: 'guard-call', closesDialogue: true, npcLeaves: false });
    expect(result.line).toMatch(/garde/);
    expect(state.city.history.at(-1)?.message).toContain(result.line);
  });

  it('déclenche une attaque au village et en privé', () => {
    const state = readyState();
    const village = contextOf(createDialogueSession(state, 'villageoise', 'hameau-des-passeurs', 'Bonjour.'));
    expect(village.guardsPresent).toBe(false);
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-villageoise'), village, 'Maëlys', 'neutral'))
      .toMatchObject({ reaction: 'attack', closesDialogue: true, npcLeaves: false });
    expect(resolveIncident(state, ensureRelation(state, 'you', 'npc-private'), SOCIAL_CONTEXTS.PRIVATE, 'PNJ', 'dutiful'))
      .toMatchObject({ reaction: 'attack', closesDialogue: true, npcLeaves: false });
  });
});
