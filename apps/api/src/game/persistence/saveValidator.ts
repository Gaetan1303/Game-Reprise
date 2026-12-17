import { createDomainInventory, type CraftingHistoryEntry } from '../../../../../packages/domain/src/crafting.js';
import type { InventoryState } from '../../../../../packages/domain/src/equipment.js';

/** Invalid stock entries are discarded rather than becoming equipable items. */
export function normalizeItemStock(
  value: unknown, isKnownItemId: (itemId: string) => boolean,
): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(
    ([itemId, quantity]) => isKnownItemId(itemId) && typeof quantity === 'number' &&
      Number.isSafeInteger(quantity) && quantity > 0,
  ));
}


/** Restores only known, positive stacks; the domain reserve cannot contain equipment instances. */
export function normalizeDomainInventory(
  value: unknown, isKnownItemId: (itemId: string) => boolean, ownerId = 'dungeon',
): InventoryState {
  const fallback = createDomainInventory(ownerId);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fallback;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.stacks)) return fallback;
  const quantities = new Map<string, number>();
  for (const entry of raw.stacks) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const stack = entry as Record<string, unknown>;
    if (typeof stack.definitionId !== 'string' || !isKnownItemId(stack.definitionId) ||
      typeof stack.quantity !== 'number' || !Number.isSafeInteger(stack.quantity) || stack.quantity <= 0) continue;
    const total = (quantities.get(stack.definitionId) ?? 0) + stack.quantity;
    if (Number.isSafeInteger(total)) quantities.set(stack.definitionId, total);
  }
  return { ...fallback, stacks: [...quantities].map(([definitionId, quantity]) => ({ definitionId, quantity })) };
}

/** Keep a bounded, structurally valid journal; old or unknown recipe labels remain readable. */
export function normalizeCraftingHistory(value: unknown): CraftingHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return [];
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== 'string' || typeof raw.recipeId !== 'string' || typeof raw.outputItemId !== 'string' ||
      typeof raw.day !== 'number' || !Number.isSafeInteger(raw.day) || raw.day < 1 ||
      typeof raw.outputQuantity !== 'number' || !Number.isSafeInteger(raw.outputQuantity) || raw.outputQuantity <= 0 ||
      typeof raw.goldCost !== 'bigint' || !Array.isArray(raw.consumed)) return [];
    const consumed = raw.consumed.flatMap((part) => {
      if (typeof part !== 'object' || part === null || Array.isArray(part)) return [];
      const item = part as Record<string, unknown>;
      return typeof item.itemId === 'string' && typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0
        ? [{ itemId: item.itemId, quantity: item.quantity }] : [];
    });
    if (consumed.length !== raw.consumed.length) return [];
    return [{ id: raw.id, day: raw.day, recipeId: raw.recipeId, outputItemId: raw.outputItemId, outputQuantity: raw.outputQuantity, consumed, goldCost: raw.goldCost }];
  }).slice(-30);
}
