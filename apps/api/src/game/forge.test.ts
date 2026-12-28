import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState } from '../gameState.js';
import { craftDomainItemCommand } from './commands/crafting.js';
import { listForgeDto } from './dto/workshop.js';
import type { GameState } from './state/types.js';

function readyState(): GameState {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  state.buildings.set('workshop', 3);
  state.dungeon.gold = 1000n;
  return state;
}

function stock(state: GameState, itemId: string): number {
  return state.domainInventory.stacks.find((stack) => stack.definitionId === itemId)?.quantity ?? 0;
}

function give(state: GameState, itemId: string, quantity: number): void {
  const stack = state.domainInventory.stacks.find((entry) => entry.definitionId === itemId);
  if (stack) stack.quantity += quantity;
  else state.domainInventory.stacks.push({ definitionId: itemId, quantity });
}

describe('forge du domaine : bonus Technomancien et atomicité', () => {
  it('affiche le coût échelonné par l’héritage et la quantité maximale fabricable', () => {
    const state = readyState();
    state.player.soul.active = ['surface.synthetic-trace'];
    give(state, 'iron-ore', 10);
    give(state, 'charcoal', 10);
    const forge = listForgeDto(state);
    const ingot = forge.recipes.find((recipe) => recipe.id === 'forge-iron-ingot')!;
    // 3 × 0,85 → 2 minerai ; 1 × 0,85 → 1 charbon (minimum 1).
    expect(ingot.inputs).toEqual([
      { itemId: 'iron-ore', quantity: 2, itemName: 'Minerai de fer' },
      { itemId: 'charcoal', quantity: 1, itemName: 'Charbon de bois' },
    ]);
    expect(ingot.available).toBe(true);
    // Stock 10/10 : 5 lingots possibles en matériaux ; or 1000/10 → 100 ; borne matériaux.
    expect(ingot.maxQuantity).toBe(5);
    const rune = forge.recipes.find((recipe) => recipe.id === 'trapwork-fire-rune')!;
    expect(rune.available).toBe(false);
    expect(rune.maxQuantity).toBe(0);
  });

  it('affiche les quantités brutes sans héritage et borne MAX par l’or', () => {
    const state = readyState();
    give(state, 'iron-ore', 30);
    give(state, 'charcoal', 30);
    state.dungeon.gold = 25n;
    const ingot = listForgeDto(state).recipes.find((recipe) => recipe.id === 'forge-iron-ingot')!;
    expect(ingot.inputs.map((input) => input.quantity)).toEqual([3, 1]);
    expect(ingot.maxQuantity).toBe(2); // 25 or / 10 or
  });

  it('débite, produit et journalise en une seule opération cohérente', () => {
    const state = readyState();
    give(state, 'iron-ore', 6);
    give(state, 'charcoal', 2);
    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot' });
    expect(state.dungeon.gold).toBe(goldBefore - 10n);
    expect(stock(state, 'iron-ore')).toBe(3);
    expect(stock(state, 'charcoal')).toBe(1);
    expect(stock(state, 'iron-ingot')).toBe(1);
    expect(state.craftingHistory).toHaveLength(1);
    expect(state.craftingHistory[0]).toMatchObject({
      recipeId: 'forge-iron-ingot', outputItemId: 'iron-ingot', outputQuantity: 1, goldCost: 10n,
    });
    expect(state.craftingHistory[0]!.consumed).toEqual([
      { itemId: 'iron-ore', quantity: 3 }, { itemId: 'charcoal', quantity: 1 },
    ]);
  });

  it('journalise les ingrédients réellement consommés avec le bonus Technomancien', () => {
    const state = readyState();
    state.player.soul.active = ['surface.synthetic-trace'];
    give(state, 'iron-ore', 6);
    give(state, 'charcoal', 2);
    const goldBefore = state.dungeon.gold;
    craftDomainItemCommand(state, { recipeId: 'forge-iron-ingot' });
    expect(state.dungeon.gold).toBe(goldBefore - 10n);
    expect(stock(state, 'iron-ore')).toBe(4); // 6 − 2
    expect(state.craftingHistory[0]!.consumed).toEqual([
      { itemId: 'iron-ore', quantity: 2 }, { itemId: 'charcoal', quantity: 1 },
    ]);
  });

  it('n’écrit rien (or, réserve, journal) quand la fabrication est refusée', () => {
    const state = readyState();
    give(state, 'iron-ore', 2); // insuffisant : 3 requis
    give(state, 'charcoal', 1);
    const goldBefore = state.dungeon.gold;
    const inventoryBefore = structuredClone(state.domainInventory.stacks);
    expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot' }))
      .toThrow('Matériaux ou composants insuffisants.');
    expect(state.dungeon.gold).toBe(goldBefore);
    expect(state.domainInventory.stacks).toEqual(inventoryBefore);
    expect(state.craftingHistory).toHaveLength(0);
  });

  it('refuse la fabrication quand l’or est insuffisant, sans toucher à la réserve', () => {
    const state = readyState();
    give(state, 'iron-ore', 6);
    give(state, 'charcoal', 2);
    state.dungeon.gold = 5n;
    const inventoryBefore = structuredClone(state.domainInventory.stacks);
    expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot' }))
      .toThrow('Or insuffisant.');
    expect(state.domainInventory.stacks).toEqual(inventoryBefore);
    expect(state.craftingHistory).toHaveLength(0);
  });
});
