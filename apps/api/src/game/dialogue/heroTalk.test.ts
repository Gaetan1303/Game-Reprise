import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CRAFTING_ITEM_DEFINITIONS } from '../../../../../packages/content/src/craftingCatalog.js';
import {
  SANCTUARY_EXCHANGES, SISTER_SPEAKER, SOUL_REPORT_SCENES, classifySoulReport,
} from '../../../../../packages/content/src/dialogue/sanctuaryTalk.js';
import { SISTER_CRAFT_LINES } from '../../../../../packages/content/src/dialogue/sisterTalk.js';
import { CRAFTING_HISTORY_LIMIT } from '../../../../../packages/domain/src/crafting.js';
import { dungeonDto } from '../dto/dungeon.js';
import { heroDto } from '../dto/hero.js';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { craftComments, sanctuaryDialogue } from './heroTalk.js';

const here = dirname(fileURLToPath(import.meta.url));
const heroLines = (scene: string) => SANCTUARY_EXCHANGES.filter((exchange) => exchange.scene === scene).map((exchange) => exchange.hero);
const sisterLines = (scene: string) => SANCTUARY_EXCHANGES.filter((exchange) => exchange.scene === scene).map((exchange) => exchange.sister);
const lineText = (id: string) => SISTER_CRAFT_LINES.find((line) => line.id === id)!.text;

function sanctuary(): GameState {
  const state = createGameState();
  state.activeView = 'sanctuary';
  state.player.name = 'Ryo';
  return state;
}

describe('dialogues du héros au Sanctuaire', () => {
  it('ne produisent rien en dehors du Sanctuaire', () => {
    const state = sanctuary();
    state.activeView = 'dashboard' as GameState['activeView'];
    expect(sanctuaryDialogue(state)).toEqual([]);
    expect(heroDto(state).soul.dialogue).toEqual([]);
  });

  it('accueillent un héros qui n’a encore rien fait, sous son nom, avec la Sœur pour répondre', () => {
    const lines = sanctuaryDialogue(sanctuary());
    expect(lines[0]).toMatchObject({ speaker: 'Ryo' });
    expect(heroLines('enter-first')).toContain(lines[0]!.text);
    if (lines.length > 1) {
      expect(lines[1]!.speaker).toBe(SISTER_SPEAKER);
      expect(sisterLines('enter-first')).toContain(lines[1]!.text);
    }
  });

  it('retombent sur « Vous » quand le héros n’a pas de nom', () => {
    const state = sanctuary();
    state.player.name = '  ';
    expect(sanctuaryDialogue(state)[0]!.speaker).toBe('Vous');
  });

  it.each(SOUL_REPORT_SCENES.map(([prefix, scene]) => [prefix, scene] as const))(
    'réagissent au rapport « %s » (scène %s)', (prefix, scene) => {
      const state = sanctuary();
      state.player.soul.report = `${prefix} · test`;
      expect(heroLines(scene)).toContain(sanctuaryDialogue(state)[0]!.text);
    },
  );

  it('donnent la priorité à la fragmentation, puis à une opération en cours, sur le dernier rapport', () => {
    const state = sanctuary();
    state.player.soul.report = 'Rituel accompli.';
    state.player.soul.ritual = { mode: 'configure', ids: [], target: null, due: 9, attending: false } as never;
    expect(heroLines('waiting')).toContain(sanctuaryDialogue(state)[0]!.text);
    state.player.soul.debt = { nextLoss: 1 };
    expect(heroLines('fragmented')).toContain(sanctuaryDialogue(state)[0]!.text);
  });

  it('sont stables pour un même état, et varient d’un jour à l’autre', () => {
    const state = sanctuary();
    state.player.soul.report = '';
    state.player.soul.assimilated = ['x'];
    const first = JSON.stringify(sanctuaryDialogue(state));
    expect(JSON.stringify(sanctuaryDialogue(state))).toBe(first);
    const days = new Set<string>();
    for (let day = 1; day <= 40; day += 1) { state.day = day; days.add(sanctuaryDialogue(state)[0]!.text); }
    expect(days.size).toBeGreaterThan(1);
  });

  it('adaptent l’échange à la cohérence de l’âme', () => {
    const state = sanctuary();
    state.player.soul.report = 'Assimilation incomplète · fragment conservé, cohérence 10/100.';
    state.player.soul.coherence = 10;
    const texts = new Set<string>();
    for (let seed = 0; seed < 80; seed += 1) { state.player.soul.seed = seed; texts.add(sanctuaryDialogue(state)[0]!.text); }
    expect(texts.has('Je n’ai plus assez de moi pour lui faire de la place.')).toBe(true);
    state.player.soul.coherence = 60;
    for (let seed = 0; seed < 80; seed += 1) { state.player.soul.seed = seed; expect(sanctuaryDialogue(state)[0]!.text).not.toBe('Je n’ai plus assez de moi pour lui faire de la place.'); }
  });

  it('ne modifient pas l’état du jeu (rien n’est enregistré dans la sauvegarde)', () => {
    const state = sanctuary();
    const before = JSON.stringify(state.player.soul);
    sanctuaryDialogue(state);
    heroDto(state);
    expect(JSON.stringify(state.player.soul)).toBe(before);
  });

  it('classent tous les rapports que le code du Sanctuaire peut écrire (garde-fou contre la dérive)', () => {
    const source = readFileSync(join(here, '..', 'soul', 'sanctuary.ts'), 'utf8');
    const assignments = [...source.matchAll(/soul\.report\s*=\s*([^;]+);/g)].map((match) => match[1]!);
    expect(assignments.length).toBeGreaterThanOrEqual(9);
    for (const right of assignments) {
      // Début de chaque message : une majuscule après un guillemet, jusqu'au prochain guillemet, `${` ou la fin.
      const messages = [...right.matchAll(/['"`]([A-ZÉ][^'"`$]*)/g)].map((match) => match[1]!);
      expect(messages.length, `aucun message lisible dans : ${right}`).toBeGreaterThan(0);
      for (const text of messages) expect(classifySoulReport(text), `rapport non classé : « ${text} »`).not.toBeNull();
    }
  });
});

const outputOf = (recipeId: string) => ({ itemId: recipeId, quantity: 1 });

function entry(index: number, recipeId: string) {
  const output = outputOf(recipeId);
  return { id: `craft-${index}`, day: 1, recipeId, outputItemId: output.itemId, outputQuantity: output.quantity, consumed: [], goldCost: 0n };
}

function withHistory(recipeIds: readonly string[]): GameState {
  const state = createGameState();
  recipeIds.forEach((recipeId, index) => state.craftingHistory.push(entry(index + 1, recipeId)));
  return state;
}

describe('commentaires de la Sœur au craft', () => {
  it('ne disent rien sans fabrication, et en donnent un par entrée du journal, dans l’ordre', () => {
    expect(craftComments(createGameState())).toEqual([]);
    const comments = craftComments(withHistory(['forge-rope', 'alchemy-mana-tincture', 'trapwork-snare']));
    expect(comments).toHaveLength(3);
    for (const comment of comments) expect(comment).toMatchObject({ speaker: SISTER_SPEAKER });
  });

  it('saluent le premier ouvrage, puis la première fois dans chaque discipline', () => {
    const comments = craftComments(withHistory(['forge-rope', 'alchemy-mana-tincture', 'trapwork-snare', 'forge-iron-ingot']));
    expect([lineText('sister-craft-first-ever-1'), lineText('sister-craft-first-ever-2')]).toContain(comments[0]!.text);
    expect(comments[1]!.text).toBe(lineText('sister-craft-first-alchemy'));
    expect(comments[2]!.text).toBe(lineText('sister-craft-first-trapwork'));
    expect(SISTER_CRAFT_LINES.filter((line) => line.when?.firstOfDiscipline).map((line) => line.text)).not.toContain(comments[3]!.text);
  });

  it('marque les jalons de 5, 10 et 25 fabrications', () => {
    const comments = craftComments(withHistory(Array.from({ length: 25 }, () => 'forge-rope')));
    expect(comments[4]!.text).toBe(lineText('sister-craft-milestone-5'));
    expect(comments[9]!.text).toBe(lineText('sister-craft-milestone-10'));
    expect(comments[24]!.text).toBe(lineText('sister-craft-milestone-25'));
    const events = new Set(SISTER_CRAFT_LINES.filter((line) => line.priority >= 8).map((line) => line.text));
    expect(comments.filter((comment) => events.has(comment!.text))).toHaveLength(4); // premier ouvrage + 3 jalons (la discipline est celle du premier)
  });

  it('n’affirme plus aucune « première fois » quand le journal a atteint sa limite', () => {
    const comments = craftComments(withHistory(Array.from({ length: CRAFTING_HISTORY_LIMIT }, () => 'forge-rope')));
    const events = new Set(SISTER_CRAFT_LINES.filter((line) => line.priority >= 8).map((line) => line.text));
    for (const comment of comments) expect(events.has(comment!.text)).toBe(false);
  });

  it('est stable, et commente même une recette disparue du catalogue', () => {
    const state = withHistory(['forge-rope', 'forge-rope']);
    state.craftingHistory.push({ ...entry(3, 'forge-rope'), recipeId: 'recette-disparue', outputItemId: 'objet-disparu' });
    const first = craftComments(state);
    expect(craftComments(state)).toEqual(first);
    expect(first[2]).toMatchObject({ speaker: SISTER_SPEAKER });
    expect(CRAFTING_ITEM_DEFINITIONS.some((item) => item.id === 'objet-disparu')).toBe(false);
  });

  it('expose les commentaires dans le DTO du journal', () => {
    expect(dungeonDto(createGameState()).forge.latestComment).toBeNull();
    const forge = dungeonDto(withHistory(['forge-rope', 'forge-rope'])).forge;
    expect(forge.history).toHaveLength(2);
    expect(forge.latestComment).toEqual(forge.history[0]!.comment);
  });
});
