import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { runInTransaction } from '../state/rollback.js';
import { createRegistry, registerDomain } from './registry.js';
import { withDomain } from './types.js';
import { spendMaterials } from '../systems/materials.js';

it('sépare les comptes, les stocks et les maîtres et restaure le registre après échec', () => {
  const state = createGameState();
  const world = state.versus = createRegistry(6);
  const a = registerDomain(state, world, 'a', 'ferry', 500n);
  const b = registerDomain(state, world, 'b', 'stone', 500n);
  const gold = state.dungeon.gold;
  withDomain(state, a, local => {
    local.services.ledger.apply(local.dungeon, -30n, 'test');
    spendMaterials(local, 1);
    local.player.mana = 0;
  });
  expect(b.dungeon.gold).toBe(500n);
  expect(state.dungeon.gold).toBe(gold);
  expect(b.domainInventory).not.toEqual(a.domainInventory);
  expect(state.player.mana).toBe(3);
  const save = exportSave(state);
  expect(restoreSave(state, save).versus).toEqual(world);
  expect(() => runInTransaction(state, () => {
    b.dungeon.gold = 0n;
    throw new Error('arrêt');
  })).toThrow();
  expect(exportSave(state)).toBe(save);
});
