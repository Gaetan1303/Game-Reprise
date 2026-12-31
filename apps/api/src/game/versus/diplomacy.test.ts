import { expect, it } from 'vitest';
import { createGameState, applyGlobalAction, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { contact, treaty, dispatch } from './diplomacy.js';
import { dungeonMaterials } from '../systems/materials.js';
import { advanceDomains } from './economy.js';

it('débite une fois le convoi, conserve son contenu au chargement et livre une fois après rupture', () => {
  const state = createGameState();
  const world = generate(state, 42, 2);
  const target = [...world.domains.keys()][0]!;
  const home = state.dungeon.id;
  const stock = dungeonMaterials(state);
  expect(() => treaty(state, home, target, 'trade')).toThrow();
  contact(state, home, target);
  treaty(state, home, target, 'trade');
  dispatch(state, home, target, 'iron-ore', 1);
  treaty(state, home, target, 'break');
  expect(dungeonMaterials(state)).toBe(stock - 1);
  const copy = restoreSave(state, exportSave(state));
  copy.city.minuteOfDay += 120;
  advanceDomains(copy);
  expect(copy.versus!.convoys[0]!.delivered).toBeTruthy();
  const before = exportSave(copy);
  advanceDomains(copy);
  expect(exportSave(copy)).toBe(before);
});

it('refuse les commandes sans autorité et les versions périmées', () => {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  const payload = { version: state.dungeon.version, seed: 5, count: 2, commandId: 'start' };
  applyGlobalAction(state, 'versus-start', payload);
  const before = exportSave(state);
  applyGlobalAction(state, 'versus-start', payload);
  expect(() => applyGlobalAction(state, 'versus-wait', payload)).toThrow();
  expect(exportSave(state)).toBe(before);
});
