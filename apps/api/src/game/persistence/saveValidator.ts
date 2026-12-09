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
