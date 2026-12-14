import { describe, expect, it } from 'vitest';
import {
  ENCYCLOPEDIA_CATEGORIES,
  ENCYCLOPEDIA_ENTRIES,
  encyclopediaEntryById,
  isEncyclopediaCondition,
} from './encyclopedia.js';

function collectLinkIds(): Set<string> {
  const ids = new Set<string>();
  for (const entry of ENCYCLOPEDIA_ENTRIES) {
    for (const level of entry.levels) {
      for (const section of level.sections ?? []) {
        for (const link of section.links ?? []) {
          ids.add(link);
        }
      }
    }
  }
  return ids;
}

describe('encyclopedia content', () => {
  it('uses stable, unique, category-scoped ids', () => {
    const ids = ENCYCLOPEDIA_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9-]+$/);
    }
    for (const entry of ENCYCLOPEDIA_ENTRIES) {
      expect(ENCYCLOPEDIA_CATEGORIES).toContain(entry.category);
    }
  });

  it('resolves every entry id and every internal link to a known entry', () => {
    for (const id of collectLinkIds()) {
      expect(encyclopediaEntryById(id), `unknown link target ${id}`).toBeDefined();
    }
    for (const entry of ENCYCLOPEDIA_ENTRIES) {
      expect(encyclopediaEntryById(entry.id)).toBe(entry);
      expect(entry.levels.length).toBeGreaterThanOrEqual(1);
      expect(entry.title.length).toBeGreaterThan(0);
    }
  });

  it('only declares well-formed discovery conditions', () => {
    for (const entry of ENCYCLOPEDIA_ENTRIES) {
      for (const level of entry.levels) {
        expect(isEncyclopediaCondition(level.condition)).toBe(true);
        for (const section of level.sections ?? []) {
          expect(section.paragraphs.length + (section.links?.length ?? 0)).toBeGreaterThan(0);
          for (const paragraph of section.paragraphs) {
            expect(paragraph.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('never duplicates entry titles inside a category', () => {
    const titlesByCategory = new Map<string, Set<string>>();
    for (const entry of ENCYCLOPEDIA_ENTRIES) {
      const titles = titlesByCategory.get(entry.category) ?? new Set<string>();
      expect(titles.has(entry.title), `duplicate title ${entry.title}`).toBe(false);
      titles.add(entry.title);
      titlesByCategory.set(entry.category, titles);
    }
  });
});
