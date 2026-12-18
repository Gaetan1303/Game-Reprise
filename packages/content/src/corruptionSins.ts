import type { SinId } from './sins.js';

/**
 * Souillure accordée par les actes de corruption du héros (jamais par l'autonomie des PNJ).
 * Les montants suivent l'échelle de `SIN_TAINT_GAINS` : l'attribution est unique par acte,
 * plafonnée à 12 par jour tous péchés confondus, et les PG de palier ne sont versés qu'une fois.
 *
 * Correspondance thématique :
 *   Orgueil  : remodeler la ville et la foi des autres (graine, doute, influence sur les patrouilles)
 *   Luxure   : subvertir une PNJ par la psyché ou l'intimité (corruption du clergé, nuit partagée)
 *   Colère   : sabotage, menace, intimidation
 *   Avarice  : tributs, butin, pillage d'une ville soumise
 */
export const CORRUPTION_TAINT = Object.freeze({
  plantSeed: Object.freeze({ sinId: 'pride' as SinId, amount: 3 }),
  corruptClergy: Object.freeze({ sinId: 'lust' as SinId, amount: 4 }),
  slipIn: Object.freeze({ sinId: 'lust' as SinId, amount: 2 }),
  influenceSurroundings: Object.freeze({ sinId: 'pride' as SinId, amount: 2 }),
  /** Choix d'event qui nourrit la corruption. */
  event: 2,
});
