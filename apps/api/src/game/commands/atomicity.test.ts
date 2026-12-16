import { describe, expect, it } from 'vitest';
import { applyGlobalAction } from './global.js';
import { createGameState } from '../state/factory.js';
import { dungeonDto } from '../dto/dungeon.js';

function stateAtIdentity() {
  const state = createGameState();
  applyGlobalAction(state, 'begin-onboarding', {});
  applyGlobalAction(state, 'continue-onboarding', {});
  return state;
}

describe('atomicité de commit-character', () => {
  it('n\'applique ni le nom ni l\'étape quand l\'apparence est invalide', () => {
    const state = stateAtIdentity();
    const versionBefore = state.dungeon.version;
    expect(() =>
      applyGlobalAction(state, 'commit-character', {
        name: 'Héros Test',
        appearance: { hair: 'couleur-inexistante', eyes: 'brun', complexion: 'pâle', style: 'sobriquet', scarVisible: false },
      }),
    ).toThrow(/apparence valide/);
    expect(state.player.name).not.toBe('Héros Test');
    expect(state.onboardingStage).toBe('identity');
    expect(state.dungeon.version).toBe(versionBefore);
  });

  it('n\'applique rien quand le portrait est invalide', () => {
    const state = stateAtIdentity();
    expect(() =>
      applyGlobalAction(state, 'commit-character', { name: 'Héros Test', portraitId: 'portrait-inexistant' }),
    ).toThrow(/portrait valide/);
    expect(state.player.name).not.toBe('Héros Test');
    expect(state.onboardingStage).toBe('identity');
  });

  it('valide un commit complet en une seule mutation', () => {
    const state = stateAtIdentity();
    const result = applyGlobalAction(state, 'commit-character', { name: 'Héros Test' });
    expect(state.player.name).toBe('Héros Test');
    expect(state.onboardingStage).toBe('origin');
    expect(result.dungeon).toEqual(dungeonDto(state));
  });
});
