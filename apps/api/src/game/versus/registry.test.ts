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

it('isole les ressources spirituelles, les bâtiments et les personnages entre domaines', () => {
  const state = createGameState();
  const world = state.versus = createRegistry(6);
  const a = registerDomain(state, world, 'a', 'ferry', 500n);
  const b = registerDomain(state, world, 'b', 'stone', 500n);
  const you = structuredClone(state.player);
  const bStatus = state.dungeon.characters.get(b.master)!.status;
  withDomain(state, a, local => {
    local.player.mana = 0;
    local.player.soul.coherence = 0;
    local.buildings = new Map(local.buildings).set('workshop', 2);
    local.domainInventory = { ...local.domainInventory, stacks: [] };
    local.dungeon.characters.get(a.master)!.status = 'dead';
  });
  expect(a.player.mana).toBe(0);
  expect(a.player.soul.coherence).toBe(0);
  expect(a.buildings.get('workshop')).toBe(2);
  expect(a.domainInventory.stacks).toHaveLength(0);
  expect(state.player).toEqual(you);
  expect(state.dungeon.characters.get(a.master)!.status).toBe('dead');
  expect(state.dungeon.characters.get(b.master)!.status).toBe(bStatus);
  expect(a.player.soul).not.toBe(state.player.soul);
  const before = exportSave(state);
  expect(() => withDomain(state, a, local => {
    local.player.mana = 1;
    throw new Error('annulation locale');
  })).toThrow(/annulation locale/);
  expect(exportSave(state)).toBe(before);
});
