import { dayEvents } from '../../../../packages/content/src/index.js';
import { startNightRaid } from './raid/start.js';
import { usePower } from './soul/resources.js';
import { addMaterials, spendMaterials } from './systems/materials.js';
import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState } from '../gameState.js';
import { craftDomainItemCommand, useDomainConsumableCommand } from './commands/crafting.js';
import { exportSave, restoreSave } from './persistence/save.js';
import { listForgeDto } from './dto/workshop.js';
import type { GameState } from './state/types.js';

function readyState(signatureId = 'blood.vital-trace'): GameState {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId });
  state.buildings.set('workshop', 3);
  state.dungeon.gold = 1000n;
  // Réserve vierge : le stock de départ de 20 matériaux nommés est retiré
  // pour que chaque test contrôle exactement son propre stock.
  state.domainInventory.stacks = [];
  state.dungeon.materials = 0;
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

  it('fabrique plusieurs unités d’un coup : or débité une fois × N, une entrée de journal par unité', () => {
    const state = readyState();
    give(state, 'iron-ore', 30);
    give(state, 'charcoal', 10);
    const goldBefore = state.dungeon.gold;
    applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot', quantity: 4 });
    expect(state.dungeon.gold).toBe(goldBefore - 40n); // 10 or × 4, débit unique
    expect(stock(state, 'iron-ore')).toBe(30 - 12);
    expect(stock(state, 'charcoal')).toBe(10 - 4);
    expect(stock(state, 'iron-ingot')).toBe(4);
    expect(state.craftingHistory).toHaveLength(4);
    expect(new Set(state.craftingHistory.map((entry) => entry.id)).size).toBe(4);
    for (const entry of state.craftingHistory) {
      expect(entry).toMatchObject({ recipeId: 'forge-iron-ingot', outputItemId: 'iron-ingot', outputQuantity: 1, goldCost: 10n });
    }
  });

  it('refuse une quantité au-delà du MAX serveur sans rien écrire', () => {
    const state = readyState();
    give(state, 'iron-ore', 6);
    give(state, 'charcoal', 2);
    state.dungeon.gold = 25n; // MAX = 2 (or)
    const before = exportSave(state);
    expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot', quantity: 3 }))
      .toThrow('Réserves ou or insuffisants pour cette quantité.');
    expect(exportSave(state)).toBe(before);
  });

  it('refuse les quantités invalides (0, négatif, non entier)', () => {
    const state = readyState();
    give(state, 'iron-ore', 30);
    give(state, 'charcoal', 10);
    for (const quantity of [0, -1, 1.5, 'trois']) {
      expect(() => applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot', quantity }))
        .toThrow('Quantité de fabrication invalide.');
    }
    expect(state.craftingHistory).toHaveLength(0);
  });

  it('exécute le MAX exact du serveur : matériaux et or épuisés juste après', () => {
    const state = readyState();
    give(state, 'iron-ore', 6); // 2 lingots max en matériaux
    give(state, 'charcoal', 2);
    state.dungeon.gold = 1000n;
    applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot', quantity: 2 });
    expect(stock(state, 'iron-ore')).toBe(0);
    expect(stock(state, 'charcoal')).toBe(0);
    expect(stock(state, 'iron-ingot')).toBe(2);
    expect(state.craftingHistory).toHaveLength(2);
  });

  it('expose l’action Boire sur les potions et applique +2/+5 mana plafonné à 10', () => {
    const state = readyState();
    give(state, 'mana-tincture', 2);
    give(state, 'greater-mana-elixir', 1);
    state.player.mana = 5;
    const forge = listForgeDto(state);
    const tincture = forge.items.find((item) => item.id === 'mana-tincture')!;
    expect(tincture.action).toMatchObject({ id: 'use-domain-consumable', enabled: true, payload: { itemId: 'mana-tincture' } });
    expect(tincture.manaRecovery).toBe(2);
    applyGlobalAction(state, 'use-domain-consumable', { itemId: 'mana-tincture' });
    expect(state.player.mana).toBe(7); // 5 + 2
    expect(stock(state, 'mana-tincture')).toBe(1);
    applyGlobalAction(state, 'use-domain-consumable', { itemId: 'greater-mana-elixir' });
    expect(state.player.mana).toBe(10); // 7 + 5 plafonné à 10
    expect(stock(state, 'greater-mana-elixir')).toBe(0);
    // Mana plein : action désactivée avec motif, commande refusée.
    const after = listForgeDto(state).items.find((item) => item.id === 'mana-tincture')!;
    expect(after.action!.enabled).toBe(false);
    expect(after.action!.disabledReason).toBe('Votre mana est déjà plein.');
    expect(() => applyGlobalAction(state, 'use-domain-consumable', { itemId: 'mana-tincture' }))
      .toThrow('Votre mana est déjà plein.');
  });

  it('refuse de boire sans potion, en raid ou avec un id inconnu', () => {
    const state = readyState();
    expect(() => applyGlobalAction(state, 'use-domain-consumable', { itemId: 'mana-tincture' }))
      .toThrow('Aucune potion de ce type en réserve.');
    give(state, 'mana-tincture', 1);
    expect(() => applyGlobalAction(state, 'use-domain-consumable', { itemId: 'not-a-potion' }))
      .toThrow('Consommable du domaine inconnu.');
    state.dayEvent = dayEvents[0]!;
    startNightRaid(state);
    // Garde du dispatcher global, puis garde propre à la commande (direct).
    expect(() => applyGlobalAction(state, 'use-domain-consumable', { itemId: 'mana-tincture' }))
      .toThrow('Finish the active raid before using other dungeon actions.');
    expect(() => useDomainConsumableCommand(state, { itemId: 'mana-tincture' }))
      .toThrow('entre deux raids');
    state.activeRaid = null;
    expect(() => applyGlobalAction(state, 'use-domain-consumable', {}))
      .toThrow('consommable du domaine est requis');
  });
});

it('ne recrédite aucun matériau après deux rechargements du lingot', () => {
  let state = readyState();
  give(state, 'iron-ore', 6);
  give(state, 'charcoal', 2);
  state.dungeon.materials = 8;
  applyGlobalAction(state, 'craft-domain-item', { recipeId: 'forge-iron-ingot' });
  expect(state.dungeon.materials).toBe(4);
  const history = structuredClone(state.craftingHistory);
  for (let reload = 0; reload < 2; reload++) {
    state = restoreSave(createGameState(), exportSave(state));
    expect(state.dungeon.materials).toBe(4);
    expect(stock(state, 'iron-ore')).toBe(3);
    expect(stock(state, 'charcoal')).toBe(1);
    expect(stock(state, 'iron-ingot')).toBe(1);
    expect(state.dungeon.gold).toBe(990n);
    expect(state.craftingHistory).toEqual(history);
  }
});

it('conserve le MAX Technomancien et les reçus de fabrication et de potion', () => {
  let state = readyState('surface.synthetic-trace');
  state.player.mana = 3;
  give(state, 'iron-ore', 10);
  give(state, 'charcoal', 5);
  give(state, 'mana-tincture', 2);
  const batch = { recipeId: 'forge-iron-ingot', quantity: 5, commandId: 'lot' };
  const potion = { itemId: 'mana-tincture', commandId: 'boire' };
  const execute = () => {
    applyGlobalAction(state, 'craft-domain-item', batch);
    applyGlobalAction(state, 'use-domain-consumable', potion);
  };
  execute();
  const version = state.dungeon.version;
  for (let i = 0; i < 2; i++) {
    state = restoreSave(createGameState(), exportSave(state));
    execute();
    expect(state.dungeon.version).toBe(version);
    expect(state.dungeon.gold).toBe(950n);
    expect(state.dungeon.materials).toBe(0);
    expect(stock(state, 'iron-ingot')).toBe(5);
    expect(stock(state, 'mana-tincture')).toBe(1);
    expect(state.player.mana).toBe(5);
    expect(state.craftingHistory).toHaveLength(5);
    expect(state.craftingHistory[0]?.consumed[0]?.quantity).toBe(2);
  }
  expect(() => applyGlobalAction(state, 'craft-domain-item', { ...batch, quantity: 1 })).toThrow('déjà utilisé');
});

it('annule le débit et le reçu si la création du journal échoue', () => {
  const state = readyState();
  give(state, 'iron-ore', 3);
  give(state, 'charcoal', 1);
  state.dungeon.materials = 4;
  const before = exportSave(state);
  const command = { commandId: 'incident', recipeId: 'forge-iron-ingot' };
  const nextId = state.nextId;
  state.nextId = () => { throw new Error('incident'); };
  expect(() => applyGlobalAction(state, 'craft-domain-item', command)).toThrow('incident');
  state.nextId = nextId;
  expect(exportSave(state)).toBe(before);
  applyGlobalAction(state, 'craft-domain-item', command);
  expect(stock(state, 'iron-ingot')).toBe(1);
});

it('poursuit la rotation après dépenses génériques et nominatives du Sanctuaire', () => {
  const state = createGameState();
  usePower(state, 'test', [{ resource: 'material', id: 'iron-ore', amount: 1 }], () => {});
  expect(state.dungeon.materials).toBe(19);
  spendMaterials(state, 1);
  const restored = restoreSave(createGameState(), exportSave(state));
  addMaterials(restored, 1);
  expect(stock(restored, 'hardwood')).toBe(3);
  expect(restored.dungeon.materials).toBe(19);
});

it('restaure la potion et le mana si le reçu échoue après consommation', () => {
  const state = readyState();
  state.player.mana = 3;
  give(state, 'mana-tincture', 2);
  const before = exportSave(state);
  Object.freeze(state.player.soul.receipts);
  expect(() => applyGlobalAction(state, 'use-domain-consumable', {
    commandId: 'incident-potion', itemId: 'mana-tincture',
  })).toThrow(TypeError);
  expect(exportSave(state)).toBe(before);
});

it('rejoue le reçu de lot complet au-delà des trente unités du journal', () => {
  const state = readyState('surface.synthetic-trace');
  give(state, 'iron-ore', 70);
  give(state, 'charcoal', 35);
  const payload = { commandId: 'grand-lot', recipeId: 'forge-iron-ingot', quantity: 35 };
  const result = applyGlobalAction(state, 'craft-domain-item', payload);
  const expected = { batch: { quantity: 35, produced: 35, gold: '350', consumed: [
    { itemId: 'iron-ore', quantity: 70 }, { itemId: 'charcoal', quantity: 35 },
  ] } };
  expect(result).toMatchObject(expected);
  expect(state.craftingHistory).toHaveLength(30);
  const restored = restoreSave(createGameState(), exportSave(state));
  expect(applyGlobalAction(restored, 'craft-domain-item', payload)).toMatchObject(expected);
  expect(restored.dungeon.gold).toBe(650n);
});
