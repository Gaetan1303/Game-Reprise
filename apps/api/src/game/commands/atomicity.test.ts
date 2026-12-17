import { describe, expect, it } from 'vitest';
import { applyGlobalAction } from './global.js';
import { createGameState } from '../state/factory.js';
import { dungeonDto } from '../dto/dungeon.js';

function stateAtIdentity() {
  const state = createGameState(true);
  applyGlobalAction(state, 'begin-onboarding');
  while (state.narrativeStepId !== 'Q01') applyGlobalAction(state, 'narrative-continue', { stepId: state.narrativeStepId, revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q01', revision: state.dungeon.version, choice: 'proceed' });
  applyGlobalAction(state, 'narrative-continue', { stepId: 'A10', revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q02', revision: state.dungeon.version, choice: 'skip' });
  for (const stepId of ['A12', 'F01']) applyGlobalAction(state, 'narrative-continue', { stepId, revision: state.dungeon.version });
  applyGlobalAction(state, 'narrative-choice', { stepId: 'Q03', revision: state.dungeon.version, choice: 'answer2' });
  applyGlobalAction(state, 'narrative-continue', { stepId: 'F04', revision: state.dungeon.version });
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

  it('ignore les anciens choix de portrait retirés de la création', () => {
    const state = stateAtIdentity();
    applyGlobalAction(state, 'commit-character', { name: 'Héros Test', portraitId: 'portrait-inexistant' });
    expect(state.reconstructionDraft?.name).toBe('Héros Test');
    expect(state.onboardingStage).toBe('origin');
  });

  it('valide un commit complet en une seule mutation', () => {
    const state = stateAtIdentity();
    const result = applyGlobalAction(state, 'commit-character', { name: 'Héros Test' });
    expect(state.player.name).toBe('Inconnu');
    expect(state.reconstructionDraft?.name).toBe('Héros Test');
    expect(state.onboardingStage).toBe('origin');
    expect(result.dungeon).toEqual(dungeonDto(state));
  });
});
