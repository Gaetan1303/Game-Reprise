import type { GameState } from '../state/types.js';
import {
  ENCYCLOPEDIA_CATEGORIES,
  ENCYCLOPEDIA_CATEGORY_LABELS,
  ENCYCLOPEDIA_ENTRIES,
  type EncyclopediaCategoryId,
  type EncyclopediaEntryDef,
} from '../../../../../packages/content/src/index.js';
import { reachedKnowledgeLevel, ensureEncyclopediaKnowledge } from './knowledge.js';

/**
 * Projection joueur de l'Encyclopédie. N'expose que les entrées découvertes,
 * uniquement les champs connus ; les liens sont filtrés vers des entrées
 * accessibles. Aucun document interne de conception ne transite ici.
 */

export interface EncyclopediaEntryDto {
  id: string;
  category: EncyclopediaCategoryId;
  title: string;
  emblem: string | null;
  level: number;
  facts: { label: string; value: string }[];
  sections: { heading: string; paragraphs: string[]; links: string[] }[];
}

export interface EncyclopediaDto {
  categories: {
    id: EncyclopediaCategoryId;
    label: string;
    entries: EncyclopediaEntryDto[];
  }[];
  recent: { id: string; title: string; day: number; isNew: boolean }[];
  currentDay: number;
}

export function encyclopediaDto(state: GameState): EncyclopediaDto {
  const knowledge = ensureEncyclopediaKnowledge(state);
  const projected = new Map<string, EncyclopediaEntryDto>();
  for (const entry of ENCYCLOPEDIA_ENTRIES) {
    const level = reachedKnowledgeLevel(state, knowledge, entry);
    if (level <= 0) {
      continue;
    }
    projected.set(entry.id, projectEntry(entry, level));
  }
  const categories = ENCYCLOPEDIA_CATEGORIES.map((id) => ({
    id,
    label: ENCYCLOPEDIA_CATEGORY_LABELS[id],
    entries: [...projected.values()].filter((entry) => entry.category === id),
  }));
  const recent = knowledge.recent
    .filter((item) => projected.has(item.id))
    .map((item) => ({
      id: item.id,
      title: projected.get(item.id)!.title,
      day: item.day,
      isNew: item.day === state.day,
    }));
  return { categories, recent, currentDay: state.day };
}

function projectEntry(entry: EncyclopediaEntryDef, level: number): EncyclopediaEntryDto {
  const facts: { label: string; value: string }[] = [];
  const sections: { heading: string; paragraphs: string[]; links: string[] }[] = [];
  for (let index = 0; index < level && index < entry.levels.length; index += 1) {
    const levelDef = entry.levels[index]!;
    for (const fact of levelDef.facts ?? []) {
      facts.push({ label: fact.label, value: fact.value });
    }
    for (const section of levelDef.sections ?? []) {
      sections.push({
        heading: section.heading,
        paragraphs: [...section.paragraphs],
        links: [],
      });
    }
  }
  return {
    id: entry.id,
    category: entry.category,
    title: entry.title,
    emblem: entry.emblem ?? null,
    level,
    facts,
    sections,
  };
}

/** Renseigne les liens d'une projection ; appelé après calcul de toutes les entrées. */
export function linkEncyclopediaEntries(dto: EncyclopediaDto, state: GameState): EncyclopediaDto {
  const knowledge = ensureEncyclopediaKnowledge(state);
  const accessible = new Set(dto.categories.flatMap((category) => category.entries.map((entry) => entry.id)));
  for (const entry of ENCYCLOPEDIA_ENTRIES) {
    const projected = dto.categories.flatMap((category) => category.entries).find((item) => item.id === entry.id);
    if (projected === undefined) {
      continue;
    }
    const knownLinks = new Set<string>();
    for (let index = 0; index < projected.level && index < entry.levels.length; index += 1) {
      for (const section of entry.levels[index]!.sections ?? []) {
        for (const link of section.links ?? []) {
          if (accessible.has(link) && (knowledge.levels[link] ?? 0) >= 1) {
            knownLinks.add(link);
          }
        }
      }
    }
    for (const section of projected.sections) {
      const sectionLinks = sectionLinksOf(entry, section.heading, knownLinks);
      section.links = [...sectionLinks];
    }
  }
  return dto;
}

function sectionLinksOf(
  entry: EncyclopediaEntryDef,
  heading: string,
  knownLinks: Set<string>,
): Set<string> {
  const links = new Set<string>();
  for (let index = 0; index < entry.levels.length; index += 1) {
    for (const section of entry.levels[index]!.sections ?? []) {
      if (section.heading !== heading) {
        continue;
      }
      for (const link of section.links ?? []) {
        if (knownLinks.has(link)) {
          links.add(link);
        }
      }
    }
  }
  return links;
}

export function buildEncyclopediaDto(state: GameState): EncyclopediaDto {
  return linkEncyclopediaEntries(encyclopediaDto(state), state);
}
