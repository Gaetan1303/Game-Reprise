/**
 * Avantages que donne un PNJ une fois conquis. Deux paliers :
 * - `love` : le lien a atteint « amoureuse » (ou plus) ;
 * - `broken` : la PNJ est brisée (break yandere ou psyché brisée).
 * Tout le tuning est ici ; la logique vit dans `apps/api/src/game/npc/perks.ts`.
 */

export type NpcMood = 'normal' | 'love' | 'broken';

/** Taverne : dormir sur place. Les deux aubergistes du jeu partagent les mêmes règles. */
export const TAVERN_KEEPER_IDS: readonly string[] = Object.freeze(['taverniere', 'ysolt']);
/** Garde en place et chevalier de l'ordre. */
export const GUARD_IDS: readonly string[] = Object.freeze(['kaede', 'olivier']);
export const GUILD_RECEPTIONIST_ID = 'receptionist';

export const NPC_PERK_TUNING = Object.freeze({
  sleep: Object.freeze({
    basePriceGold: 20n,
    minutes: 120,
    coherence: 20,
    /** Ristourne sur la nuit, en pourcentage du prix de base. */
    discountPercent: Object.freeze({ normal: 0, love: 50, broken: 80 }),
    /** Chance qu'elle s'y glisse (pourcentage). */
    slipInChance: Object.freeze({ normal: 0, love: 25, broken: 50 }),
    slipInCoherence: 15,
    slipInAttachment: 4,
    /** Brisée et prête à quitter son ancien lien : attachement gagné chaque jour. */
    marriageAttachmentPerDay: 2,
  }),
  guards: Object.freeze({
    trainingMinutes: 90,
    trainingBaseXp: Object.freeze({ love: 20, broken: 30 }),
    trainingXpPerLevel: Object.freeze({ love: 4, broken: 6 }),
    reportsMinutes: 30,
    reportsHeatCut: 2,
    reportsInfamyCut: 6,
    influenceMinutes: 45,
    influenceDefenseCut: 6,
    influenceChaosBp: 100,
  }),
  guild: Object.freeze({
    officeMinutes: 45,
    officeMaterials: Object.freeze({ love: 3, broken: 6 }),
    /** Ristourne sur la création de monstres, en pourcentage. */
    monsterDiscountPercent: Object.freeze({ normal: 0, love: 15, broken: 40 }),
    /** Brisée : monstres introduits en ville et commerce parallèle, chaque jour. */
    smugglingChaosBp: 100,
    smugglingGold: 25n,
  }),
});
