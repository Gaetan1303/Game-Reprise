import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { dungeonDto } from '../dto/dungeon.js';
import { normalizeCraftingHistory, normalizeDomainInventory } from './saveValidator.js';
import { exportSave, restoreSave } from './save.js';
import { applyGlobalAction } from '../commands/global.js';

describe('domain crafting persistence and DTO', () => {
  it('initializes the independent domain reserve and exposes the forge', () => {
    const state = createGameState();
    expect(state.domainInventory.kind).toBe('domain');
    // Réserve nominative : le stock de départ de 20 unités est réparti sur
    // les 9 matériaux bruts nommés (répartition cyclique déterministe).
    expect(state.domainInventory.stacks.filter((stack) => stack.quantity > 0)).toHaveLength(9);
    expect(state.domainInventory.stacks.reduce((total, stack) => total + stack.quantity, 0)).toBe(20);
    expect(state.dungeon.materials).toBe(20);
    expect(state.craftingHistory).toEqual([]);
    expect(dungeonDto(state).forge.history).toEqual([]);
    expect(dungeonDto(state).forge.recipes).toHaveLength(16);
    expect(dungeonDto(state).forge.recipes.every(recipe => !recipe.available)).toBe(true);
    expect(dungeonDto(state).forge.items.some(item => item.id === 'trap:snare' && item.quantity === 0)).toBe(true);
  });

  it('routes domain crafting actions and rejects unknown recipes without mutating state', () => {
    const state = createGameState();
    // Global management actions require the initial trap/monster setup to be complete.
    state.setupComplete = true;
    const before = structuredClone(state.domainInventory);
    expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'not-in-catalog' }))
      .toThrow('Cette recette de forge n’existe pas.');
    expect(state.domainInventory).toEqual(before);
    expect(state.craftingHistory).toEqual([]);
  });

  it('round-trips the domain crafting journal and defaults missing fields for legacy saves', () => {
    const state = createGameState();
    state.craftingHistory.push({ id: 'craft-1', day: 1, recipeId: 'recipe-1', outputItemId: 'potion-1', outputQuantity: 2, consumed: [{ itemId: 'herb-1', quantity: 3 }], goldCost: 0n });
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(restored.domainInventory.kind).toBe('domain');
    expect(restored.craftingHistory).toEqual(state.craftingHistory);
  });

  it('migrates the legacy generic material counter into named stacks without player action', () => {
    const state = createGameState();
    state.setupComplete = true;
    // Vieille sauvegarde : compteur générique 50, aucune réserve nominative.
    const snapshot = JSON.parse(exportSave(state)) as Record<string, unknown>;
    delete snapshot.materialsVersion;
    delete snapshot.materialCursor;
    delete snapshot.domainInventory;
    snapshot.dungeon = { ...(snapshot.dungeon as Record<string, unknown>), materials: 50 };

    const migrated = restoreSave(createGameState(), JSON.stringify(snapshot));
    expect(migrated.dungeon.materials).toBe(50);
    expect(migrated.domainInventory.stacks.reduce((total, stack) => total + stack.quantity, 0)).toBe(50);
    expect(migrated.domainInventory.stacks.every((stack) => stack.quantity > 0)).toBe(true);

    // Idempotent au rechargement : aucune conversion supplémentaire.
    const reloaded = restoreSave(createGameState(), exportSave(migrated));
    expect(reloaded.dungeon.materials).toBe(50);
  });

  it('normalizes only known positive domain stacks and merges duplicate ids', () => {
    const normalized = normalizeDomainInventory({
      stacks: [
        { definitionId: 'ore', quantity: 2 },
        { definitionId: 'ore', quantity: 3 },
        { definitionId: 'unknown', quantity: 9 },
        { definitionId: 'ore', quantity: -1 },
      ],
    }, (id) => id === 'ore');
    expect(normalized.stacks).toEqual([{ definitionId: 'ore', quantity: 5 }]);
    expect(normalized.instances).toEqual([]);
    expect(normalized.kind).toBe('domain');
  });

  it('bounds and validates the crafting journal', () => {
    const valid = { id: 'c1', day: 2, recipeId: 'r1', outputItemId: 'potion', outputQuantity: 1,
      consumed: [{ itemId: 'herb', quantity: 2 }], goldCost: 3n };
    expect(normalizeCraftingHistory([valid, { ...valid, id: 2 }])).toEqual([valid]);
    expect(normalizeCraftingHistory(Array.from({ length: 35 }, (_, index) => ({ ...valid, id: `c${index}` }))).length).toBe(30);
  });
});

it('migre le compteur avec des pièges anciens et ignore tout écart moderne', () => {
  const state = createGameState();
  state.domainInventory.stacks = [{ definitionId: 'trap:snare', quantity: 2 }];
  state.dungeon.materials = 50;
  const save = JSON.parse(exportSave(state));
  expect(save.dungeon.materials).toBe(0);
  save.dungeon.materials = 50;
  expect(restoreSave(createGameState(), JSON.stringify(save)).dungeon.materials).toBe(0);
  delete save.materialsVersion;
  delete save.materialCursor;
  const migrated = restoreSave(createGameState(), JSON.stringify(save));
  expect(migrated.dungeon.materials).toBe(50);
  expect(migrated.domainInventory.stacks).toContainEqual({ definitionId: 'trap:snare', quantity: 2 });
  save.domainInventory.stacks.push({ definitionId: 'iron-ore', quantity: 4 });
  expect(restoreSave(createGameState(), JSON.stringify(save)).dungeon.materials).toBe(4);
});
