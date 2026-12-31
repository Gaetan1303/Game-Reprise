import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { runInTransaction } from '../state/rollback.js';

it('reproduit les sites, maîtres, résidents et défenses puis recharge les domaines sans régénération', () => {
  const state = createGameState();
  const world = generate(state, 42, 2);
  expect(generate(createGameState(), 42, 2)).toEqual(world);
  expect(world.territories.size).toBe(3);
  const rival = [...world.domains.values()][0]!;
  expect(rival.dungeon.slaves.size).toBe(2);
  expect(rival.dungeon.ledger.length).toBe(3);
  expect(restoreSave(state, exportSave(state)).versus).toEqual(world);
});

it('refuse une génération non finançable sans laisser de personnages orphelins', () => {
  const state = createGameState();
  const before = exportSave(state);
  expect(() => runInTransaction(state, () => generate(state, 1, 2, 0n))).toThrow();
  expect(exportSave(state)).toBe(before);
});
