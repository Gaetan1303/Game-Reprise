import { describe, expect, it } from 'vitest';
import { CRAFTING_RECIPE_DEFINITIONS } from '../craftingCatalog.js';
import {
  SISTER_CRAFT_LINES, SISTER_CRAFT_MILESTONES, craftDiscipline, pickSisterCraftComment, sisterCraftLineMatches,
  type SisterCraftContext,
} from './sisterTalk.js';

const FORBIDDEN = /\b(fr[èe]re|s[œo]eur|ryo|souverain)\b/i;
const NUMBER_WORDS: Record<number, string> = { 5: 'Cinq', 10: 'Dix', 25: 'Vingt-cinq' };

const base = (over: Partial<SisterCraftContext> = {}): SisterCraftContext => ({
  recipeId: 'forge-iron-ingot', discipline: 'forge', outputKind: 'component',
  firstEver: false, firstOfDiscipline: false, milestone: null, ...over,
});

describe('commentaires de la Sœur au craft : catalogue', () => {
  it('a des identifiants uniques, du texte entre guillemets et un repli sans condition', () => {
    const ids = SISTER_CRAFT_LINES.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const line of SISTER_CRAFT_LINES) {
      expect(line.id).toMatch(/^sister-craft-/);
      expect(line.text, line.id).toMatch(/^« .+ »$/);
      expect(line.text, line.id).not.toMatch(/[{}]|undefined|TODO/);
      expect(line.text, line.id).not.toMatch(FORBIDDEN);
    }
    expect(SISTER_CRAFT_LINES.some((line) => line.priority === 0 && line.when === undefined)).toBe(true);
  });


  it('commente chaque recette du catalogue', () => {
    for (const recipe of CRAFTING_RECIPE_DEFINITIONS) {
      const specific = SISTER_CRAFT_LINES.filter((line) => line.when?.recipeId === recipe.id);
      const generic = SISTER_CRAFT_LINES.filter((line) => line.when?.recipeId === undefined && line.when?.discipline === craftDiscipline(recipe.id));
      expect(specific.length + generic.length, recipe.id).toBeGreaterThan(0);
    }
  });

  it('a une réplique par jalon, qui nomme le bon nombre', () => {
    for (const milestone of SISTER_CRAFT_MILESTONES) {
      const lines = SISTER_CRAFT_LINES.filter((line) => line.when?.milestone === milestone);
      expect(lines.length, `jalon ${milestone}`).toBeGreaterThan(0);
      for (const line of lines) expect(line.text, line.id).toContain(NUMBER_WORDS[milestone]);
    }
    for (const line of SISTER_CRAFT_LINES) {
      if (line.when?.milestone !== undefined) expect(SISTER_CRAFT_MILESTONES, line.id).toContain(line.when.milestone);
    }
  });

  it('classe les événements (premier ouvrage, jalons) au-dessus des remarques ordinaires', () => {
    for (const line of SISTER_CRAFT_LINES) {
      const isEvent = line.when?.firstEver || line.when?.firstOfDiscipline || line.when?.milestone !== undefined;
      expect(line.priority >= 8, line.id).toBe(Boolean(isEvent));
    }
  });
});

describe('choix du commentaire', () => {
  it('trouve un commentaire pour toute recette dans toute situation', () => {
    for (const recipe of CRAFTING_RECIPE_DEFINITIONS) {
      for (const firstEver of [false, true]) {
        for (const firstOfDiscipline of [false, true]) {
          for (const milestone of [null, ...SISTER_CRAFT_MILESTONES]) {
            const context = base({ recipeId: recipe.id, discipline: craftDiscipline(recipe.id), firstEver, firstOfDiscipline, milestone });
            const line = pickSisterCraftComment(context, 'craft-1');
            expect(line, JSON.stringify(context)).toBeDefined();
            expect(sisterCraftLineMatches(line!, context)).toBe(true);
          }
        }
      }
    }
  });

  it('retient toujours un événement quand il y en a un', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      expect(pickSisterCraftComment(base({ firstEver: true }), `s${seed}`)!.id).toMatch(/first-ever/);
      expect(pickSisterCraftComment(base({ milestone: 10 }), `s${seed}`)!.id).toBe('sister-craft-milestone-10');
      expect(pickSisterCraftComment(base({ discipline: 'alchemy', firstOfDiscipline: true }), `s${seed}`)!.id).toBe('sister-craft-first-alchemy');
    }
  });

  it('commente une recette précise, mais pas toujours de la même façon (variété)', () => {
    const snare = { recipeId: 'trapwork-snare', discipline: 'trapwork' as const, outputKind: 'trap' as const };
    const ids = new Set(Array.from({ length: 100 }, (_, i) => pickSisterCraftComment(base(snare), `craft-${i}`)!.id));
    expect(ids.has('sister-craft-snare')).toBe(true);
    expect(ids.size).toBeGreaterThanOrEqual(3);
    for (const id of ids) expect(id).not.toMatch(/first-ever|milestone|first-(forge|alchemy|trapwork)/);
  });

  it('est stable pour une même entrée du journal', () => {
    const context = base({ recipeId: 'alchemy-mana-tincture', discipline: 'alchemy', outputKind: 'consumable' });
    for (let i = 0; i < 20; i += 1) expect(pickSisterCraftComment(context, `craft-${i}`)!.id).toBe(pickSisterCraftComment(context, `craft-${i}`)!.id);
  });

  it('retombe sur le repli pour une recette et une discipline inconnues', () => {
    const line = pickSisterCraftComment(base({ recipeId: 'recette-inconnue', discipline: undefined, outputKind: 'component' }), 'x')!;
    expect(line.priority <= 3).toBe(true);
  });

  it('ne retourne rien si le catalogue est vide', () => {
    expect(pickSisterCraftComment(base(), 'x', [])).toBeUndefined();
  });
});
