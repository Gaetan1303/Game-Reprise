/**
 * Dialogues du héros au Sanctuaire et commentaires de la Sœur au craft.
 * La prose est dans packages/content/src/dialogue/{sanctuaryTalk,sisterTalk}.ts ; ce module lit l'état du jeu
 * et compose le résultat. Tout est dérivé : rien n'est enregistré dans la sauvegarde.
 */
import { CRAFTING_ITEM_DEFINITIONS, CRAFTING_RECIPE_DEFINITIONS } from '../../../../../packages/content/src/craftingCatalog.js';
import {
  SISTER_SPEAKER, coherenceBand, pickSanctuaryExchange, sanctuaryScene,
} from '../../../../../packages/content/src/dialogue/sanctuaryTalk.js';
import {
  SISTER_CRAFT_MILESTONES, craftDiscipline, pickSisterCraftComment, type SisterCraftContext, type SisterCraftKind,
} from '../../../../../packages/content/src/dialogue/sisterTalk.js';
import { CRAFTING_HISTORY_LIMIT } from '../../../../../packages/domain/src/crafting.js';
import type { GameState } from '../state/types.js';

export interface SpokenLine {
  speaker: string;
  text: string;
}

const heroName = (state: GameState): string => state.player.name?.trim() || 'Vous';

/** Échange du Sanctuaire : une réplique du héros, souvent suivie d'une réponse de la Sœur. Vide hors du Sanctuaire. */
export function sanctuaryDialogue(state: GameState): SpokenLine[] {
  if (state.activeView !== 'sanctuary') return [];
  const soul = state.player.soul;
  const scene = sanctuaryScene({
    report: soul.report,
    fragmented: soul.debt !== null,
    busy: soul.ritual !== null || soul.operation !== null || soul.analysis !== null,
    untouched: soul.report === '' && soul.assimilated.length === 0 && soul.learned.length === 0,
  });
  const exchange = pickSanctuaryExchange(scene, coherenceBand(soul.coherence), `${soul.seed}:${state.day}:${soul.report}`);
  if (exchange === undefined) return [];
  const lines: SpokenLine[] = [{ speaker: heroName(state), text: exchange.hero }];
  if (exchange.sister !== undefined) lines.push({ speaker: SISTER_SPEAKER, text: exchange.sister });
  return lines;
}

const kindOfItem = new Map<string, SisterCraftKind>(
  CRAFTING_ITEM_DEFINITIONS.map((item) => [item.id, item.kind === 'trap' ? 'trap' : item.kind === 'consumable' ? 'consumable' : 'component']),
);
const disciplineOfRecipe = new Map(CRAFTING_RECIPE_DEFINITIONS.map((recipe) => [recipe.id, craftDiscipline(recipe.id)]));

/**
 * Un commentaire de la Sœur par entrée du journal de fabrication (même ordre que `state.craftingHistory`).
 * Quand le journal a atteint sa limite, les plus anciennes entrées ont disparu : on n'affirme alors plus de
 * « première fois » ni de jalon, faute de pouvoir les prouver.
 */
export function craftComments(state: GameState): (SpokenLine | null)[] {
  const history = state.craftingHistory;
  const complete = history.length < CRAFTING_HISTORY_LIMIT;
  const seen = new Set<string>();
  return history.map((entry, index) => {
    const discipline = disciplineOfRecipe.get(entry.recipeId) ?? craftDiscipline(entry.recipeId);
    const context: SisterCraftContext = {
      recipeId: entry.recipeId,
      discipline,
      outputKind: kindOfItem.get(entry.outputItemId) ?? 'component',
      firstEver: complete && index === 0,
      firstOfDiscipline: complete && discipline !== undefined && !seen.has(discipline),
      milestone: complete && SISTER_CRAFT_MILESTONES.includes(index + 1) ? index + 1 : null,
    };
    if (discipline !== undefined) seen.add(discipline);
    const line = pickSisterCraftComment(context, entry.id);
    return line === undefined ? null : { speaker: SISTER_SPEAKER, text: line.text };
  });
}
