import { beforeEach, describe, expect, it } from 'vitest';
import { clearNarrativeEventSubscribers, publishEvent } from './events.js';
import { createEmptyState, normalizeNarrativeRuntimeState } from './persistence.js';
import * as narrativeState from './state.js';

beforeEach(() => {
  clearNarrativeEventSubscribers();
  narrativeState.clearAll();
});

describe('durcissement des événements et saves narratives', () => {
  it('accepte le même événement et refuse toute collision de contenu', () => {
    const input = {
      id: 'stable-event', type: 'PERSON_RECRUITED', correlationId: 'recruit:1', minute: 4,
      payload: { personId: 'npc-1' },
    };
    const first = publishEvent(input);

    expect(publishEvent(input)).toEqual(first);
    expect(() => publishEvent({ ...input, payload: { personId: 'npc-2' } })).toThrow('Conflit d’ID');
    expect(() => publishEvent({ ...input, correlationId: 'recruit:2' })).toThrow('Conflit d’ID');
    expect(narrativeState.listEvents()).toHaveLength(1);
  });

  it('refuse les références vides et les receipts de commande dupliqués', () => {
    const empty = createEmptyState();
    expect(() => normalizeNarrativeRuntimeState({
      ...empty,
      events: [{
        id: 'event:1', type: 'TIME_ADVANCED', schemaVersion: 1, minute: 1, sequence: 1,
        correlationId: 'time:1', causationId: '', payload: {},
      }],
    })).toThrow('Invalid narrative event');

    expect(() => normalizeNarrativeRuntimeState({
      ...empty,
      memory: [{
        id: 'memory:1', type: 'fact', subject: 'hero', participants: [''], source: {}, minute: 0,
        importance: 1, visibility: 'private', facts: [],
      }],
    })).toThrow('Invalid narrative memory');

    const receipt = { requestId: 'same', fingerprint: 'x', instanceId: 'instance:1' };
    expect(() => normalizeNarrativeRuntimeState({ ...empty, commandReceipts: [receipt, receipt] }))
      .toThrow('duplicate narrative command receipt');
  });
});
