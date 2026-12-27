/**
 * Tirage stable : même entrée, même résultat, sans état. Sert aux répliques dérivées de l'état du jeu
 * (rien n'est enregistré dans la sauvegarde) : un rafraîchissement de l'écran ne change pas la réplique.
 */
export function stableRoll(...parts: readonly (string | number)[]): number {
  let hash = 2166136261;
  for (const char of parts.join('|')) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822519);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 4294967296;
}

/** Choisit un élément de façon stable ; `undefined` si la liste est vide. */
export function stablePick<T>(items: readonly T[], ...parts: readonly (string | number)[]): T | undefined {
  return items.length === 0 ? undefined : items[Math.min(items.length - 1, Math.floor(stableRoll(...parts) * items.length))];
}
