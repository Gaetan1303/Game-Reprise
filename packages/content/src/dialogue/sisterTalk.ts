/**
 * Commentaires de la Sœur quand le héros fabrique quelque chose.
 *
 * Un commentaire est rattaché à une entrée du journal de fabrication et dérivé du journal : rien n'est enregistré
 * dans la sauvegarde, et un rafraîchissement de l'écran ne change pas le commentaire (tirage stable sur l'id de l'entrée).
 * Même présence que dans le Sanctuaire (voir sanctuaryTalk.ts) : sans nom, sans lien de parenté dit, sans passé révélé.
 */
export type CraftingDiscipline = 'forge' | 'alchemy' | 'trapwork';

/** Classification narrative provisoire, sans modifier le catalogue métier. */
export function craftDiscipline(id: string): CraftingDiscipline | undefined {
  const prefix = id.split('-')[0];
  return prefix === 'forge' || prefix === 'alchemy' || prefix === 'trapwork' ? prefix : undefined;
}
import { stablePick, stableRoll } from './stableRoll.js';

export type SisterCraftKind = 'trap' | 'consumable' | 'component';

/** Jalons de fabrication commentés (nombre de fabrications du journal, journal non tronqué). */
export const SISTER_CRAFT_MILESTONES: readonly number[] = [5, 10, 25];

export interface SisterCraftContext {
  readonly recipeId: string;
  readonly discipline: CraftingDiscipline | undefined;
  readonly outputKind: SisterCraftKind;
  /** Première fabrication du journal (jamais affirmé si le journal a été tronqué). */
  readonly firstEver: boolean;
  /** Première fois dans cette discipline. */
  readonly firstOfDiscipline: boolean;
  /** Numéro de fabrication quand c'est un jalon, sinon `null`. */
  readonly milestone: number | null;
}

export interface SisterCraftLine {
  readonly id: string;
  readonly text: string;
  /** 8 et plus : événement (premier ouvrage, jalon), toujours retenu. */
  readonly priority: number;
  readonly when?: {
    readonly recipeId?: string;
    readonly discipline?: CraftingDiscipline;
    readonly outputKind?: SisterCraftKind;
    readonly firstEver?: true;
    readonly firstOfDiscipline?: true;
    readonly milestone?: number;
  };
}

const L = (id: string, priority: number, text: string, when?: SisterCraftLine['when']): SisterCraftLine =>
  ({ id: `sister-craft-${id}`, priority, text, ...(when ? { when } : {}) });

export const SISTER_CRAFT_LINES: readonly SisterCraftLine[] = Object.freeze([
  // --- Événements ------------------------------------------------------------------------------
  L('first-ever-1', 9, '« Ton premier ouvrage. Peu importe ce que c’est : garde-le en tête, il compte. »', { firstEver: true }),
  L('first-ever-2', 9, '« Voilà. Le premier est toujours le plus lent à venir. Les suivants iront plus vite. »', { firstEver: true }),
  L('first-forge', 8, '« Du fer travaillé de tes mains. C’est un langage qui ne ment pas. »', { firstOfDiscipline: true, discipline: 'forge' }),
  L('first-alchemy', 8, '« De l’alchimie, maintenant. Garde les fenêtres ouvertes. Je dis ça, je ne dis rien. »', { firstOfDiscipline: true, discipline: 'alchemy' }),
  L('first-trapwork', 8, '« Un piège que tu as fait toi-même. Tu sauras mieux que personne où il mord. »', { firstOfDiscipline: true, discipline: 'trapwork' }),
  L('milestone-5', 8, '« Cinq fabrications déjà. Tes mains commencent à savoir avant toi. »', { milestone: 5 }),
  L('milestone-10', 8, '« Dix. À ce rythme, l’atelier va finir par ressembler à quelqu’un. »', { milestone: 10 }),
  L('milestone-25', 8, '« Vingt-cinq ouvrages. Je ne te dirai pas que c’est beaucoup. Je te dirai que ça se voit. »', { milestone: 25 }),
  // --- Recettes précises -----------------------------------------------------------------------
  L('iron-ingot', 7, '« Un lingot propre. Il n’y a pas de raccourci, c’est ce que j’aime là-dedans. »', { recipeId: 'forge-iron-ingot' }),
  L('iron-spikes', 7, '« Des pointes. Garde-les loin de tes mains : elles ne feront pas la différence. »', { recipeId: 'forge-iron-spikes' }),
  L('rope', 7, '« De la corde. Rien de plus utile, rien de moins glorieux. »', { recipeId: 'forge-rope' }),
  L('caustic-oil', 7, '« Cette huile ronge tout, y compris la patience. Ferme bien le flacon. »', { recipeId: 'alchemy-caustic-oil' }),
  L('volatile-powder', 7, '« De la poudre volatile. Pas près du feu. Pas près de moi non plus. »', { recipeId: 'alchemy-volatile-powder' }),
  L('refined-crystal', 7, '« Il brille. Ne le regarde pas trop longtemps : c’est précisément ce qu’il veut. »', { recipeId: 'alchemy-refined-crystal' }),
  L('mana-tincture', 7, '« Pour ton mana, pas pour mes nerfs. Bois-la entre deux raids, pas pendant. »', { recipeId: 'alchemy-mana-tincture' }),
  L('greater-elixir', 7, '« Quatre d’un coup. Ton mana te dira merci. Ton sommeil, moins. »', { recipeId: 'alchemy-greater-mana-elixir' }),
  L('snare', 7, '« Un collet. Simple, honnête. Les visiteurs ne verront rien venir. »', { recipeId: 'trapwork-snare' }),
  L('spike-ball', 7, '« Une boule hérissée de pointes qui se balance. Je préfère ne pas imaginer l’accueil. »', { recipeId: 'trapwork-spike-ball' }),
  L('dart', 7, '« Des fléchettes à l’huile caustique. Tu deviens inventif. Je ne suis pas sûre que ce soit rassurant. »', { recipeId: 'trapwork-dart' }),
  L('fire-rune', 7, '« Une rune de feu. Peu de gens en fabriquent. Ne la range pas près de la poudre. »', { recipeId: 'trapwork-fire-rune' }),
  // --- Par type d'objet ------------------------------------------------------------------------
  L('trap-1', 3, '« Un piège de plus pour tes salles. Les intrus apprécieront… à leur manière. »', { outputKind: 'trap' }),
  L('trap-2', 3, '« Il ira dans une salle, il attendra, il fera son travail. Un bon piège est un bon employé. »', { outputKind: 'trap' }),
  L('potion-1', 3, '« Elle se boit entre deux raids, pas pendant. Pense à ta réserve. »', { outputKind: 'consumable' }),
  L('potion-2', 3, '« Une potion fabriquée : tu sais ce qu’elle contient. Ce n’est pas rien. »', { outputKind: 'consumable' }),
  L('component-1', 3, '« Un composant de plus. Rien de spectaculaire. Tout est là-dedans. »', { outputKind: 'component' }),
  L('component-2', 3, '« Une pièce de plus pour l’ouvrage suivant. »', { outputKind: 'component' }),
  // --- Par discipline --------------------------------------------------------------------------
  L('forge', 2, '« Le fer garde la mémoire de la main qui l’a frappé. »', { discipline: 'forge' }),
  L('alchemy', 2, '« Dose, temps, patience. Le reste est de la poésie. »', { discipline: 'alchemy' }),
  L('trapwork', 2, '« Un piège ne se pose pas, il s’installe. Prends ton temps. »', { discipline: 'trapwork' }),
  // --- Repli -----------------------------------------------------------------------------------
  L('fallback-1', 0, '« C’est fait. Un ouvrage de plus qui n’existait pas ce matin. »'),
  L('fallback-2', 0, '« Bien. Continue. »'),
]);

export function sisterCraftLineMatches(line: SisterCraftLine, context: SisterCraftContext): boolean {
  const w = line.when;
  if (w === undefined) return true;
  if (w.recipeId !== undefined && w.recipeId !== context.recipeId) return false;
  if (w.discipline !== undefined && w.discipline !== context.discipline) return false;
  if (w.outputKind !== undefined && w.outputKind !== context.outputKind) return false;
  if (w.firstEver && !context.firstEver) return false;
  if (w.firstOfDiscipline && !context.firstOfDiscipline) return false;
  if (w.milestone !== undefined && w.milestone !== context.milestone) return false;
  return true;
}

/**
 * Commentaire pour une fabrication. Les événements (priorité ≥ 8) l'emportent toujours ; sinon la ligne la plus
 * précise est retenue 3 fois sur 5, pour ne pas répéter la même remarque à chaque fabrication de la même recette.
 */
export function pickSisterCraftComment(
  context: SisterCraftContext,
  seed: string | number,
  lines: readonly SisterCraftLine[] = SISTER_CRAFT_LINES,
): SisterCraftLine | undefined {
  const pool = lines.filter((line) => sisterCraftLineMatches(line, context));
  if (pool.length === 0) return undefined;
  const priorities = [...new Set(pool.map((line) => line.priority))].sort((a, b) => b - a);
  const top = priorities[0]!;
  let tier = top;
  if (top < 8 && priorities.length > 1 && stableRoll('tier', context.recipeId, seed) >= 0.6) {
    tier = stablePick(priorities.slice(1), 'lower', context.recipeId, seed)!;
  }
  return stablePick(pool.filter((line) => line.priority === tier), 'line', context.recipeId, seed);
}
