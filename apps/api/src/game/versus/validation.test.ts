import { expect, it } from 'vitest';
import { createGameState, applyGlobalAction, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { advanceDomains } from './economy.js';

it('rejette une référence de contrôle orpheline et une cargaison négative', () => {
  const state = createGameState();
  generate(state, 42, 2);
  const before = exportSave(state);
  const save = JSON.parse(before);
  save.versus.territories.value[0][1].control = 'absent';
  expect(() => restoreSave(state, JSON.stringify(save))).toThrow(/régionale/);
  save.versus.territories.value[0][1].control = state.dungeon.id;
  save.versus.convoys.push({ id: 'bad', from: 'demo', to: [...state.versus!.domains.keys()][0], itemId: 'iron-ore', due: 600, quantity: -1 });
  expect(() => restoreSave(state, JSON.stringify(save))).toThrow(/régionale/);
  expect(exportSave(state)).toBe(before);
});

it('reprend les chantiers d’un rival et conserve la progression du héros', () => {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  const world = generate(state, 42, 1);
  const before = structuredClone(state.player);
  applyGlobalAction(state, 'versus-wait', { version: state.dungeon.version });
  const copy = restoreSave(state, exportSave(state));
  expect(copy.versus).toEqual(world);
  expect(copy.player.sin).toEqual(before.sin);
  expect(copy.player.soul).toEqual(before.soul);
  copy.city.minuteOfDay += 240;
  advanceDomains(copy);
  expect([...copy.versus!.domains.values()][0]!.buildings.get('workshop')).toBe(1);
});
