import type { DomainEvent } from './types.js';
import { isDeepStrictEqual } from 'node:util';
import { NARRATIVE_LIMITS } from './types.js';
import * as state from './state.js';
import { resumeWithEvent } from './engine.js';

/** Bus local synchrone ; aucun transport réseau dans le lot 2. */
export interface NarrativeEventInput {
  id?: string;
  type: string;
  correlationId: string;
  minute: number;
  payload: unknown;
  causationId?: string;
}

export type NarrativeEventSubscriber = (event: DomainEvent) => void;

const subscribers: NarrativeEventSubscriber[] = [];
let cascadeDepth = 0;

export function subscribeNarrativeEvents(subscriber: NarrativeEventSubscriber): () => void {
  subscribers.push(subscriber);
  return () => {
    const index = subscribers.indexOf(subscriber);
    if (index >= 0) subscribers.splice(index, 1);
  };
}

export function clearNarrativeEventSubscribers(): void {
  subscribers.length = 0;
}

function assertEventInput(input: NarrativeEventInput): void {
  if (typeof input.type !== 'string' || input.type.length === 0) {
    throw new TypeError('Le type d’événement narratif est requis.');
  }
  if (typeof input.correlationId !== 'string' || input.correlationId.length === 0) {
    throw new TypeError('La corrélation de l’événement narratif est requise.');
  }
  if (!Number.isSafeInteger(input.minute) || input.minute < 0) {
    throw new TypeError('La minute de l’événement narratif est invalide.');
  }
  if (!('payload' in input)) {
    throw new TypeError('Le payload de l’événement narratif est requis.');
  }
}

/**
 * Publie un événement une seule fois, notifie les abonnés dans l’ordre
 * d’inscription puis reprend les instances dont la corrélation correspond
 * exactement. Les réceptions évitent les transitions doubles.
 */
export function publishEvent(input: NarrativeEventInput): DomainEvent {
  assertEventInput(input);
  if (input.id !== undefined) {
    const existing = state.getEvent(input.id);
    if (existing) {
      const identical = existing.type === input.type && existing.minute === input.minute &&
        existing.correlationId === input.correlationId && existing.causationId === input.causationId &&
        isDeepStrictEqual(existing.payload, input.payload);
      if (!identical) throw new Error(`Conflit d’ID d’événement narratif : ${input.id}.`);
      return existing;
    }
  }
  if (cascadeDepth >= NARRATIVE_LIMITS.maxEventCascade) {
    throw new Error('Cascade d’événements narratifs trop profonde.');
  }

  const sequence = state.nextEventSequence();
  const event: DomainEvent = {
    id: input.id ?? `narrative-event-${sequence}`,
    type: input.type,
    schemaVersion: 1,
    minute: input.minute,
    sequence,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    payload: input.payload,
  };
  state.appendEvent(event);
  cascadeDepth += 1;
  try {
    for (const subscriber of [...subscribers]) subscriber(event);
    for (const instance of state.listWaitingInstances()) {
      const wait = instance.wait;
      if (wait === null || wait.eventType !== event.type || wait.correlationId !== event.correlationId) continue;
      const receiptKey = `event:${event.id}:instance:${instance.id}`;
      if (state.hasEventReceipt(receiptKey)) continue;
      resumeWithEvent({
        instanceId: instance.id,
        revision: instance.revision,
        event,
        minute: event.minute,
      });
      state.recordEventReceipt(receiptKey);
    }
  } finally {
    cascadeDepth -= 1;
  }
  return event;
}
