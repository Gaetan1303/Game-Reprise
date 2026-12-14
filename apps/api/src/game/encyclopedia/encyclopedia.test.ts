import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { syncEncyclopediaKnowledge } from './knowledge.js';
import { buildEncyclopediaDto, type EncyclopediaDto } from './dto.js';
import { exportSave, restoreSave } from '../persistence/save.js';

function projectedIds(dto: EncyclopediaDto): string[] {
  return dto.categories.flatMap((category) => category.entries.map((entry) => entry.id));
}

function projectedEntry(dto: EncyclopediaDto, id: string) {
  return dto.categories.flatMap((category) => category.entries).find((entry) => entry.id === id);
}

function preparedState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  return state;
}

describe('encyclopedia knowledge', () => {
  it('hides every undiscovered entry from a new player, including its title', () => {
    const state = preparedState();
    syncEncyclopediaKnowledge(state);
    const dto = buildEncyclopediaDto(state);
    const ids = projectedIds(dto);

    expect(ids).toContain('world-helliyard');
    expect(ids).toContain('help-raids');
    for (const secret of ['world-raiders', 'faction-ouroboros', 'faction-veiled-hand', 'character-kael', 'character-isolde', 'place-dragonscale-forge', 'creature-slime']) {
      expect(ids).not.toContain(secret);
    }
    const serialized = JSON.stringify(dto);
    for (const forbidden of ['Dragonscale Forge', 'Veiled Hand', 'Ouroboros', 'Kael', 'Slime']) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('reveals entries only through real progression and never shows unknown fields', () => {
    const state = preparedState();
    state.storyFlags.PROLOGUE_STARTED = true;
    syncEncyclopediaKnowledge(state);
    const dto = buildEncyclopediaDto(state);

    const kael = projectedEntry(dto, 'character-kael');
    expect(kael).toBeDefined();
    expect(kael!.level).toBe(1);
    expect(kael!.sections.map((section) => section.heading)).toContain('Mentor of the Awakening');
    expect(kael!.sections.map((section) => section.heading)).not.toContain('Taken');

    state.storyFlags.FLAG_KAEL_TAKEN = true;
    syncEncyclopediaKnowledge(state);
    const enriched = buildEncyclopediaDto(state);
    const kaelEnriched = projectedEntry(enriched, 'character-kael');
    expect(kaelEnriched!.level).toBe(2);
    expect(kaelEnriched!.sections.map((section) => section.heading)).toContain('Taken');
    expect(kaelEnriched!.sections.length).toBe(2);
  });

  it('keeps partial knowledge separate: a partial entry does not leak deeper sections', () => {
    const state = preparedState();
    state.storyFlags['SEEN_prologue-report'] = true;
    syncEncyclopediaKnowledge(state);
    const serialized = JSON.stringify(buildEncyclopediaDto(state));
    expect(serialized).toContain('The Scar');
    expect(serialized).not.toContain('Taken by a shadow');
  });

  it('links only towards accessible entries', () => {
    const state = preparedState();
    state.storyFlags.PROLOGUE_STARTED = true;
    syncEncyclopediaKnowledge(state);
    const dto = buildEncyclopediaDto(state);
    const ids = new Set(projectedIds(dto));
    for (const entry of dto.categories.flatMap((category) => category.entries)) {
      for (const section of entry.sections) {
        for (const link of section.links) {
          expect(ids.has(link), `link ${link} of ${entry.id} points to a hidden entry`).toBe(true);
        }
      }
    }
    const helliyard = projectedEntry(dto, 'world-helliyard')!;
    expect(helliyard.sections.some((section) => section.links.includes('glossary-nexus'))).toBe(true);
  });

  it('records creature discoveries from placed monsters and their evolutions', () => {
    const state = preparedState();
    const room = [...state.dungeon.rooms.values()][0]!;
    room.occupants.push({
      kind: 'monster',
      id: 'monster-1',
      monsterId: 'slime',
      level: 1,
      experience: 0,
      evolutionId: null,
      hp: 10,
      attack: 1,
      combatStyle: 'physical',
      lustAttack: 0,
      effects: [],
    });
    syncEncyclopediaKnowledge(state);
    const discovered = buildEncyclopediaDto(state);
    const slime = projectedEntry(discovered, 'creature-slime');
    expect(slime).toBeDefined();
    expect(slime!.level).toBe(1);
    expect(projectedIds(discovered)).not.toContain('creature-goblin-guard');

    room.occupants[0]!.evolutionId = 'big-slime';
    syncEncyclopediaKnowledge(state);
    const evolved = buildEncyclopediaDto(state);
    expect(projectedEntry(evolved, 'creature-slime')!.level).toBe(2);
    expect(JSON.stringify(evolved)).toContain('Evolution observed');
  });

  it('persists visited town locations into knowledge', () => {
    const state = preparedState();
    state.activeTownLocationId = 'adventurers-guild';
    syncEncyclopediaKnowledge(state);
    state.activeTownLocationId = null;
    syncEncyclopediaKnowledge(state);
    const dto = buildEncyclopediaDto(state);
    expect(projectedIds(dto)).toContain('place-adventurers-guild');
    expect(projectedIds(dto)).toContain('faction-adventurers-guild');
  });

  it('flags fresh discoveries in the recent list', () => {
    const state = preparedState();
    state.storyFlags.PROLOGUE_STARTED = true;
    syncEncyclopediaKnowledge(state);
    const dto = buildEncyclopediaDto(state);
    const recent = dto.recent.find((item) => item.id === 'character-kael');
    expect(recent).toBeDefined();
    expect(recent!.day).toBe(state.day);
    expect(recent!.isNew).toBe(true);
  });

  it('persists knowledge through save and restore, and migrates old saves', () => {
    const state = preparedState();
    state.storyFlags.PROLOGUE_STARTED = true;
    syncEncyclopediaKnowledge(state);
    const save = exportSave(state);

    const restored = restoreSave(createGameState(), save);
    expect(restored.encyclopedia?.levels['character-kael']).toBe(1);
    expect(restored.encyclopedia?.firstSeenDay['character-kael']).toBe(state.day);

    const legacy = JSON.parse(save) as Record<string, unknown>;
    delete legacy.encyclopedia;
    delete legacy.storyFlags;
    const migrated = restoreSave(createGameState(), JSON.stringify(legacy));
    syncEncyclopediaKnowledge(migrated);
    expect(migrated.encyclopedia?.levels['world-helliyard']).toBe(1);
    expect(migrated.encyclopedia?.levels['character-kael']).toBeUndefined();
  });

  it('ignores forged or unknown knowledge from a tampered save', () => {
    const state = preparedState();
    const save = exportSave(state);
    const tampered = JSON.parse(save) as Record<string, unknown>;
    tampered.encyclopedia = {
      levels: { 'faction-veiled-hand': 4, 'not-an-entry': 2, 'character-kael': 99 },
      visitedTownLocations: ['slave-market', 'forged-location'],
      recent: [{ id: 'character-kael', day: 1 }, { id: 'nope', day: 1 }],
    };
    const restored = restoreSave(createGameState(), JSON.stringify(tampered));
    expect(restored.encyclopedia?.levels['faction-veiled-hand']).toBeUndefined();
    expect(restored.encyclopedia?.levels['character-kael']).toBeUndefined();
    expect(restored.encyclopedia?.visitedTownLocations).toEqual(['slave-market']);
    const recentIds = restored.encyclopedia?.recent.map((item) => item.id) ?? [];
    expect(recentIds).not.toContain('nope');
    expect(recentIds).not.toContain('faction-veiled-hand');
    expect(recentIds).not.toContain('character-kael');
  });
});
