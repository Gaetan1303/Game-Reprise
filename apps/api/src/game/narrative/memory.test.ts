import { beforeEach, describe, expect, it } from 'vitest';
import { confirmNarrativeMemoryFact, rememberNarrative } from './memory.js';
import { normalizeNarrativeRuntimeState } from './persistence.js';
import {
  clearAll,
  compactNarrativeMemory,
  exportNarrativeState,
  listNarrativeMemory,
  restoreNarrativeState,
  setLastMinute,
} from './state.js';

beforeEach(() => {
  clearAll();
});

describe('mémoire narrative structurée', () => {
  it('fait un aller-retour persisté et indexe sujet, type et instance', () => {
    setLastMinute(12);
    const rumor = rememberNarrative({
      type: 'rumor',
      subject: 'tsunade',
      participants: ['hero', 'tsunade'],
      source: { eventId: 'event:1', instanceId: 'tsunade:instance:1' },
      importance: 2,
      visibility: 'player',
      facts: [{ key: 'location', value: 'casino', confirmed: false }],
    });
    rememberNarrative({
      type: 'fact',
      subject: 'tsunade',
      participants: ['hero'],
      source: { instanceId: 'tsunade:instance:1' },
      importance: 1,
      visibility: 'private',
      facts: [{ key: 'debt', value: 500, confirmed: true }],
    });

    const snapshot = normalizeNarrativeRuntimeState(exportNarrativeState());
    clearAll();
    restoreNarrativeState(snapshot);

    expect(listNarrativeMemory({ subject: 'tsunade' })).toHaveLength(2);
    expect(listNarrativeMemory({ type: 'rumor' }).map((entry) => entry.id)).toEqual([rumor.id]);
    expect(listNarrativeMemory({ instanceId: 'tsunade:instance:1' })).toHaveLength(2);
    expect(listNarrativeMemory({ confirmed: true })).toHaveLength(1);
    expect(snapshot.memorySequence).toBe(2);
  });

  it('confirme un fait sans dupliquer la mémoire', () => {
    const rumor = rememberNarrative({
      type: 'rumor',
      subject: 'tsunade',
      participants: ['hero'],
      source: {},
      importance: 1,
      visibility: 'player',
      facts: [{ key: 'location', value: 'casino', confirmed: false }],
    });

    const confirmed = confirmNarrativeMemoryFact(rumor.id, 'location', 'taverne');

    expect(confirmed.facts).toEqual([{ key: 'location', value: 'taverne', confirmed: true }]);
    expect(listNarrativeMemory()).toHaveLength(1);
    expect(listNarrativeMemory({ confirmed: true })).toHaveLength(1);
  });

  it('compacte les entrées les plus anciennes et met à jour les index', () => {
    for (let index = 0; index < 3; index += 1) {
      rememberNarrative({
        id: `memory:${index}`,
        type: index === 0 ? 'rumor' : 'fact',
        subject: index === 0 ? 'old' : 'current',
        participants: [],
        source: {},
        minute: index,
        importance: 1,
        visibility: 'private',
        facts: [],
      });
    }

    const removed = compactNarrativeMemory(2);

    expect(removed.map((entry) => entry.id)).toEqual(['memory:0']);
    expect(listNarrativeMemory({ subject: 'old' })).toEqual([]);
    expect(listNarrativeMemory({ subject: 'current' })).toHaveLength(2);
  });

  it('normalise les saves antérieures et refuse une mémoire invalide', () => {
    const legacy = { ...normalizeNarrativeRuntimeState(undefined), memory: undefined, memorySequence: undefined };
    const normalized = normalizeNarrativeRuntimeState(legacy);
    expect(normalized.memory).toEqual([]);
    expect(normalized.memorySequence).toBe(0);

    expect(() => normalizeNarrativeRuntimeState({ ...normalized, memory: [{ id: 'bad' }] })).toThrow(
      'Invalid narrative memory',
    );
  });
});
