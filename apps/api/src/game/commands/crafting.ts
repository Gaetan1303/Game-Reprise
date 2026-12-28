import { dungeonMaterials } from '../systems/materials.js';
import { CRAFTING_HISTORY_LIMIT, applyCraftingConsumption, applyCraftingInventoryTransaction, scaledRecipeInputs, stackQuantity } from '../../../../../packages/domain/src/crafting.js';
import { craftingRecipeFor } from '../../../../../packages/content/src/craftingCatalog.js';
import type { GameState } from '../state/types.js';
import { domainCraftingQuote, maxCraftableQuantity } from '../systems/crafting.js';
import { requireString } from './validation.js';
import { heritageMultiplier } from '../soul/heritages.js';
import { DOMAIN_POTION_MANA, PLAYER_MANA_CAP } from '../state/definitions.js';

export function craftDomainItemCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const recipeId = requireString(payload.recipeId, 'Une recette de forge est requise.');
  const recipe = craftingRecipeFor(recipeId);
  if (recipe === undefined) throw new Error('Cette recette de forge n’existe pas.');

  const quote = domainCraftingQuote(state, recipe);
  if (!quote.available) throw new Error(quote.reason ?? 'Fabrication indisponible.');

  // Quantité : autorité serveur — le MAX est recalculé ici, jamais déduit du client.
  const rawQuantity: unknown = payload.quantity;
  const requested = rawQuantity === undefined ? 1 : rawQuantity;
  if (typeof requested !== 'number' || !Number.isSafeInteger(requested) || requested < 1) {
    throw new Error('Quantité de fabrication invalide.');
  }
  const scaledInputs = scaledRecipeInputs(recipe, heritageMultiplier(state, 'crafting-material-cost'));
  if (requested > maxCraftableQuantity(state, scaledInputs, quote)) {
    throw new Error('Réserves ou or insuffisants pour cette quantité.');
  }

  // Toutes les transactions sont préparées avant la moindre mutation (atomicité) :
  // débit, production et journal s'écrivent ensemble ou pas du tout.
  const transactions = [];
  let inventory = state.domainInventory;
  for (let index = 0; index < requested; index += 1) {
    // Héritage Technomancien : −15 % au coût en matériaux de fabrication.
    const transaction = applyCraftingInventoryTransaction(inventory, recipe, {
      materialCostMultiplier: heritageMultiplier(state, 'crafting-material-cost'),
    });
    transactions.push(transaction);
    inventory = transaction.inventory;
  }

  const totalGold = quote.goldCost * BigInt(requested);
  if (totalGold > 0n) {
    state.services.ledger.apply(state.dungeon, -totalGold, `craft-domain:${recipe.id}`);
  }
  state.domainInventory = inventory;
  state.dungeon.materials = dungeonMaterials(state);
  // Journal : une entrée par unité fabriquée, même pour un clic MAX.
  const entries = transactions.map((transaction) => ({
    id: `craft-${state.nextId()}`,
    day: state.day,
    recipeId: recipe.id,
    outputItemId: transaction.produced.itemId,
    outputQuantity: transaction.produced.quantity,
    consumed: transaction.consumed,
    goldCost: quote.goldCost,
  }));
  state.craftingHistory = [...state.craftingHistory, ...entries].slice(-CRAFTING_HISTORY_LIMIT);
}

/**
 * Boit une potion fabriquée à la forge depuis la réserve du domaine (une unité,
 * aucun second paiement) : Teinture +2 mana, Grand élixir +5 mana, plafond héros 10.
 */
export function useDomainConsumableCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const itemId = requireString(payload.itemId, 'Un consommable du domaine est requis.');
  const recovery = DOMAIN_POTION_MANA[itemId];
  if (recovery === undefined) throw new Error('Consommable du domaine inconnu.');
  if (state.activeRaid !== null && !state.activeRaid.complete) {
    throw new Error('Les potions de la forge s’utilisent entre deux raids.');
  }
  if (stackQuantity(state.domainInventory, itemId) <= 0) throw new Error('Aucune potion de ce type en réserve.');
  if (state.player.mana >= PLAYER_MANA_CAP) throw new Error('Votre mana est déjà plein.');
  state.domainInventory = applyCraftingConsumption(state.domainInventory, itemId, 1);
  state.dungeon.materials = dungeonMaterials(state);
  state.player.mana = Math.min(PLAYER_MANA_CAP, state.player.mana + recovery);
}
