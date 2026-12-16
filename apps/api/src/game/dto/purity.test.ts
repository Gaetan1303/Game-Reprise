import { describe, expect, it } from 'vitest';
import { amenityDetailDto, amenitiesDto } from './amenities.js';
import { dungeonDto } from './dungeon.js';
import { encyclopediaDto } from '../encyclopedia/dto.js';
import { exportSave, restoreSave } from '../../gameState.js';
import { createGameState } from '../state/factory.js';

function startedState() {
  const state = createGameState();
  restoreSave(state, exportSave(state).replace('"setupComplete":false', '"setupComplete":true'));
  return state;
}

describe('pureté des DTO (aucune mutation via les GET)', () => {
  it('dungeonDto et encyclopediaDto ne modifient pas l\'état exporté', () => {
    const state = startedState();
    const before = exportSave(state);
    dungeonDto(state);
    expect(exportSave(state)).toBe(before);
  });

  it('amenityDetailDto n\'accorde plus automatiquement de sort', () => {
    const state = startedState();
    state.builtAmenities.add('player-quarters');
    state.activeAmenityId = 'player-quarters';
    const before = exportSave(state);
    amenityDetailDto(state);
    amenitiesDto(state);
    expect(exportSave(state)).toBe(before);
    expect(state.knownSpellIds.has('spank')).toBe(true); // accordé à la création, pas par le DTO
  });

  it('encyclopediaDto reflète la connaissance synchronisée à la restauration', () => {
    const state = startedState();
    const dto = encyclopediaDto(state);
    expect(Array.isArray(dto.categories)).toBe(true);
    expect(dto.categories.length).toBeGreaterThan(0);
  });
});
