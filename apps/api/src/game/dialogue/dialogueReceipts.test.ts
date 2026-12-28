import { describe, expect, it } from 'vitest';
import { applyGlobalAction } from '../commands/global.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { currentDialogue } from './state.js';
import type { GameState } from '../state/types.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.player.name = 'You';
  ensureCityState(state);
  state.surface.position = 'city';
  state.surface.knownNpcs['villageoise'] = 'city-streets';
  state.surface.district = 'city-streets';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function openDialogue(state: GameState, commandId = 'dlg-open') {
  const result = applyGlobalAction(state, 'start-dialogue', { npcId: 'villageoise', commandId }) as { dialogue: { dialogueId: string; revision: number } };
  return result.dialogue;
}

describe('reçus d’idempotence des commandes de dialogue', () => {
  it('rejouer une action sociale avec le même commandId ne double pas le coût', () => {
    const state = readyState();
    const dto = openDialogue(state);
    const minutesBefore = state.city.minuteOfDay;
    const payload = { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet', commandId: 'greet-1' };

    const first = applyGlobalAction(state, 'dialogue-action', payload) as { dialogue: { revision: number } };
    const minutesAfterFirst = state.city.minuteOfDay;
    const revisionAfterFirst = currentDialogue(state)!.revision;
    expect(minutesAfterFirst).toBe(minutesBefore + 5);
    expect(revisionAfterFirst).toBe(dto.revision + 1);
    expect(first.dialogue.revision).toBe(revisionAfterFirst);

    // Rejeu à l’identique (même commandId, même charge) : reçu retourné, aucun coût rejoué.
    const replay = applyGlobalAction(state, 'dialogue-action', payload) as { dialogue: { revision: number } };
    expect(state.city.minuteOfDay).toBe(minutesAfterFirst);
    expect(currentDialogue(state)!.revision).toBe(revisionAfterFirst);
    expect(replay.dialogue.revision).toBe(first.dialogue.revision);
  });

  it('réutiliser un commandId de dialogue avec une autre charge est refusé', () => {
    const state = readyState();
    const dto = openDialogue(state);
    applyGlobalAction(state, 'dialogue-action', { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet', commandId: 'greet-2' });
    const revision = currentDialogue(state)!.revision;
    expect(() => applyGlobalAction(state, 'dialogue-action', {
      dialogueId: dto.dialogueId, revision, actionId: 'discuss', commandId: 'greet-2',
    })).toThrow(/déjà utilisé/);
  });

  it('un rejeu de fermeture ne consomme pas une autre session en attente', () => {
    const state = readyState();
    const dto = openDialogue(state);
    const payload = { dialogueId: dto.dialogueId, commandId: 'end-1' };
    applyGlobalAction(state, 'end-dialogue', payload);
    expect(currentDialogue(state)?.status ?? 'CLOSED').toBe('CLOSED');
    // Le rejeu retourne le reçu sans rouvrir ni fermer une session tierce.
    expect(() => applyGlobalAction(state, 'end-dialogue', payload)).not.toThrow();
  });

  it('sans commandId, le comportement historique est inchangé', () => {
    const state = readyState();
    const dto = openDialogue(state, 'dlg-open-noid');
    // Sans commandId, pas de reçu : la seconde exécution avec la même révision
    // est refusée comme obsolète (comportement d’avant les reçus).
    applyGlobalAction(state, 'dialogue-action', { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet' });
    expect(() => applyGlobalAction(state, 'dialogue-action', { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet' }))
      .toThrow(/obsolète|actualisez/i);
  });
});
