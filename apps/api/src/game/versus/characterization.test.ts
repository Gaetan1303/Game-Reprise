import { expect, it } from 'vitest';
import { createGameState, applyGlobalAction, exportSave, restoreSave } from '../../gameState.js';
import { dungeonMaterials } from '../systems/materials.js';
import { captureRollback, restoreRollback } from '../state/rollback.js';

it('préserve les ressources, états individuels, liens et coûts historiques au retour de sauvegarde', () => {
  const state = createGameState();
  state.setupComplete = true;
  const resident = state.dungeon.slaves.get('slave-1')!;
  resident.lust = 37;
  const restored = restoreSave(state, exportSave(state));
  expect(restored.dungeon.slaves.get(resident.id)).toMatchObject({ lust: 37, characterId: resident.characterId });
  expect(restored.player.sin).toEqual(state.player.sin);
  expect(restored.player.soul).toEqual(state.player.soul);
  const gold = restored.dungeon.gold;
  const stock = dungeonMaterials(restored);
  applyGlobalAction(restored, 'construct-building', { buildingId: 'workshop' });
  expect(restored.dungeon.gold).toBe(gold - 400n);
  expect(dungeonMaterials(restored)).toBe(stock - 10);
  expect(restored.buildings.get('workshop')).toBe(1);
});

it('restaure les réserves, l’identité et les ressources du héros après une mutation', () => {
  const state = createGameState();
  const before = exportSave(state);
  const rollback = captureRollback(state);
  state.services.ledger.apply(state.dungeon, -10n, 'test');
  state.player.mana = 0;
  state.dungeon.characters.clear();
  state.domainInventory.stacks.length = 0;
  restoreRollback(state, rollback);
  expect(exportSave(state)).toBe(before);
});
