import type {
  NarrativeCheckpoint,
  NarrativeInstance,
  NarrativeAutonomousReceipt,
  NarrativeMemoryEntry,
  NarrativeRuntimeState,
  Ref,
  Scalar,
  WaitState,
} from './types.js';
import { isInteger, isRecord } from '../state/validation.js';

const STATUSES = new Set(['active', 'waiting', 'completed', 'failed', 'abandoned']);
const DEADLINE_POLICIES = new Set(['continue', 'fail', 'abandon']);
const REF_KINDS = new Set(['person', 'location', 'faction', 'item']);

function isScalar(value: unknown): value is Scalar {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function nonNegativeInteger(value: unknown): value is number {
  return isInteger(value) && value >= 0;
}

function trailingCounter(value: string, marker: string): number {
  const index = value.lastIndexOf(marker);
  if (index < 0) return 0;
  const suffix = value.slice(index + marker.length);
  if (!/^\d+$/.test(suffix)) return 0;
  const counter = Number(suffix);
  return Number.isSafeInteger(counter) ? counter : 0;
}

function repairedCounter(values: string[], marker: string, fallback: number): number {
  return values.reduce((maximum, value) => Math.max(maximum, trailingCounter(value, marker)), fallback);
}

function validateScalarRecord(value: unknown, path: string): void {
  if (!isRecord(value) || Object.values(value).some((entry) => !isScalar(entry))) {
    throw new TypeError(`Invalid narrative scalar record at ${path}.`);
  }
}

function validateRef(value: unknown, path: string): asserts value is Ref {
  if (!isRecord(value) || typeof value.kind !== 'string' || !REF_KINDS.has(value.kind) ||
    typeof value.id !== 'string' || value.id.length === 0) {
    throw new TypeError(`Invalid narrative reference at ${path}.`);
  }
}

function validateWait(value: unknown, path: string): asserts value is WaitState | null {
  if (value === null) return;
  if (!isRecord(value) || typeof value.eventType !== 'string' || value.eventType.length === 0 ||
    typeof value.correlationId !== 'string' || value.correlationId.length === 0 ||
    (value.deadline !== undefined && !nonNegativeInteger(value.deadline)) ||
    (value.priority !== undefined && !isInteger(value.priority)) ||
    (value.onDeadline !== undefined && (typeof value.onDeadline !== 'string' || !DEADLINE_POLICIES.has(value.onDeadline)))) {
    throw new TypeError(`Invalid narrative wait at ${path}.`);
  }
}

function validateStack(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.some((frame) =>
    !isRecord(frame) || typeof frame.graphId !== 'string' || typeof frame.returnNode !== 'string')) {
    throw new TypeError(`Invalid narrative stack at ${path}.`);
  }
  value.forEach((frame, index) => {
    if (frame.variables !== undefined) validateScalarRecord(frame.variables, `${path}[${index}].variables`);
  });
}

function validateInstance(value: unknown, path: string): asserts value is NarrativeInstance {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0 ||
    typeof value.scenarioId !== 'string' || value.scenarioId.length === 0 ||
    !nonNegativeInteger(value.scenarioVersion) || value.scenarioVersion < 1 ||
    !nonNegativeInteger(value.revision) || typeof value.nodeId !== 'string' || value.nodeId.length === 0 ||
    !nonNegativeInteger(value.visit) || typeof value.status !== 'string' || !STATUSES.has(value.status) ||
    !nonNegativeInteger(value.createdAt) || !nonNegativeInteger(value.updatedAt) ||
    (value.graphId !== undefined && (typeof value.graphId !== 'string' || value.graphId.length === 0)) ||
    (value.checkpointId !== null && typeof value.checkpointId !== 'string')) {
    throw new TypeError(`Invalid narrative instance at ${path}.`);
  }
  validateScalarRecord(value.variables, `${path}.variables`);
  if (!isRecord(value.bindings)) throw new TypeError(`Invalid narrative bindings at ${path}.bindings.`);
  for (const [name, ref] of Object.entries(value.bindings)) validateRef(ref, `${path}.bindings.${name}`);
  validateStack(value.stack, `${path}.stack`);
  validateWait(value.wait, `${path}.wait`);
}

function validateCheckpoint(value: unknown, path: string): asserts value is NarrativeCheckpoint {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0 ||
    typeof value.instanceId !== 'string' || value.instanceId.length === 0 ||
    typeof value.nodeId !== 'string' || value.nodeId.length === 0 ||
    !nonNegativeInteger(value.visit) || !nonNegativeInteger(value.revision) ||
    !nonNegativeInteger(value.presentationCursor) || !nonNegativeInteger(value.createdAt) ||
    (value.graphId !== undefined && (typeof value.graphId !== 'string' || value.graphId.length === 0)) ||
    typeof value.manual !== 'boolean') {
    throw new TypeError(`Invalid narrative checkpoint at ${path}.`);
  }
  validateStack(value.stack, `${path}.stack`);
  validateWait(value.wait, `${path}.wait`);
}

function validateEvent(value: unknown, path: string): void {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0 ||
    typeof value.type !== 'string' || value.type.length === 0 || value.schemaVersion !== 1 ||
    !nonNegativeInteger(value.minute) || !nonNegativeInteger(value.sequence) || value.sequence < 1 ||
    typeof value.correlationId !== 'string' || value.correlationId.length === 0 ||
    !Object.hasOwn(value, 'payload') ||
    (value.causationId !== undefined && (typeof value.causationId !== 'string' || value.causationId.length === 0))) {
    throw new TypeError(`Invalid narrative event at ${path}.`);
  }
}

function validateMemory(value: unknown, path: string): asserts value is NarrativeMemoryEntry {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length === 0 ||
    typeof value.type !== 'string' || value.type.length === 0 ||
    typeof value.subject !== 'string' || value.subject.length === 0 ||
    !Array.isArray(value.participants) || value.participants.some((entry) => typeof entry !== 'string' || entry.length === 0) ||
    !isRecord(value.source) ||
    (value.source.eventId !== undefined && (typeof value.source.eventId !== 'string' || value.source.eventId.length === 0)) ||
    (value.source.instanceId !== undefined && (typeof value.source.instanceId !== 'string' || value.source.instanceId.length === 0)) ||
    !nonNegativeInteger(value.minute) || !isInteger(value.importance) ||
    typeof value.visibility !== 'string' || !['public', 'player', 'private'].includes(value.visibility) ||
    !Array.isArray(value.facts)) {
    throw new TypeError(`Invalid narrative memory at ${path}.`);
  }
  const factKeys = new Set<string>();
  for (const [index, fact] of value.facts.entries()) {
    if (!isRecord(fact) || typeof fact.key !== 'string' || fact.key.length === 0 ||
      !isScalar(fact.value) || typeof fact.confirmed !== 'boolean' || factKeys.has(fact.key)) {
      throw new TypeError(`Invalid narrative memory fact at ${path}.facts[${index}].`);
    }
    factKeys.add(fact.key);
  }
}

function validateAutonomousReceipt(value: unknown, path: string): asserts value is NarrativeAutonomousReceipt {
  if (!isRecord(value) || typeof value.templateId !== 'string' || value.templateId.length === 0 ||
    typeof value.lastEventId !== 'string' || value.lastEventId.length === 0 ||
    !nonNegativeInteger(value.lastMinute) || !nonNegativeInteger(value.count)) {
    throw new TypeError(`Invalid narrative autonomous receipt at ${path}.`);
  }
}

/** Valide et clone le bloc narratif ; une version future est refusée. */
export function normalizeNarrativeRuntimeState(value: unknown): NarrativeRuntimeState {
  if (value === undefined) return createEmptyState();
  if (!isRecord(value) || value.version !== 1) {
    throw new TypeError('Unsupported narrative save version.');
  }
  if (!Array.isArray(value.instances) || !Array.isArray(value.checkpoints) ||
    !Array.isArray(value.events) || !Array.isArray(value.effectReceipts) ||
    !Array.isArray(value.eventReceipts) || !Array.isArray(value.commandReceipts) ||
    !nonNegativeInteger(value.instanceCounter) || !nonNegativeInteger(value.checkpointCounter) ||
    !nonNegativeInteger(value.eventSequence) || !nonNegativeInteger(value.lastMinute) ||
    !value.effectReceipts.every((entry) => typeof entry === 'string') ||
    !value.eventReceipts.every((entry) => typeof entry === 'string')) {
    throw new TypeError('Invalid narrative save envelope.');
  }

  const memory = value.memory ?? [];
  const memorySequence = value.memorySequence ?? 0;
  const autonomousReceipts = value.autonomousReceipts ?? [];
  if (!Array.isArray(memory) || !nonNegativeInteger(memorySequence) || !Array.isArray(autonomousReceipts)) {
    throw new TypeError('Invalid narrative memory envelope.');
  }
  const autonomousTemplateIds = new Set<string>();
  autonomousReceipts.forEach((entry, index) => {
    validateAutonomousReceipt(entry, `narrative.autonomousReceipts[${index}]`);
    if (autonomousTemplateIds.has(entry.templateId)) {
      throw new TypeError(`Duplicate narrative autonomous receipt ${entry.templateId}.`);
    }
    autonomousTemplateIds.add(entry.templateId);
  });
  const memoryIds = new Set<string>();
  memory.forEach((entry, index) => {
    validateMemory(entry, `narrative.memory[${index}]`);
    if (memoryIds.has(entry.id)) throw new TypeError(`Duplicate narrative memory ${entry.id}.`);
    memoryIds.add(entry.id);
  });

  const instanceIds = new Set<string>();
  value.instances.forEach((entry, index) => {
    validateInstance(entry, `narrative.instances[${index}]`);
    if (instanceIds.has(entry.id)) throw new TypeError(`Duplicate narrative instance ${entry.id}.`);
    instanceIds.add(entry.id);
  });
  const checkpointIds = new Set<string>();
  value.checkpoints.forEach((entry, index) => {
    validateCheckpoint(entry, `narrative.checkpoints[${index}]`);
    if (checkpointIds.has(entry.id)) throw new TypeError(`Duplicate narrative checkpoint ${entry.id}.`);
    if (!instanceIds.has(entry.instanceId)) throw new TypeError(`Checkpoint references missing instance ${entry.instanceId}.`);
    checkpointIds.add(entry.id);
  });
  const eventIds = new Set<string>();
  value.events.forEach((entry, index) => {
    validateEvent(entry, `narrative.events[${index}]`);
    if (eventIds.has(entry.id)) throw new TypeError(`Duplicate narrative event ${entry.id}.`);
    eventIds.add(entry.id);
  });
  const commandRequestIds = new Set<string>();
  value.commandReceipts.forEach((entry, index) => {
    if (!isRecord(entry) || typeof entry.requestId !== 'string' || entry.requestId.length === 0 ||
      typeof entry.fingerprint !== 'string' || typeof entry.instanceId !== 'string' ||
      entry.instanceId.length === 0 || commandRequestIds.has(entry.requestId)) {
      throw new TypeError(`Invalid or duplicate narrative command receipt at index ${index}.`);
    }
    commandRequestIds.add(entry.requestId);
  });

  const instances = value.instances.map((entry) => ({
    ...entry,
    graphId: entry.graphId ?? entry.scenarioId,
  }));
  const scenariosByInstance = new Map(instances.map((entry) => [entry.id, entry.scenarioId]));
  const checkpoints = value.checkpoints.map((entry) => ({
    ...entry,
    graphId: entry.graphId ?? scenariosByInstance.get(entry.instanceId) ?? entry.instanceId,
  }));
  const eventSequence = repairedCounter(
    value.events.map((entry) => entry.id),
    'narrative-event-',
    value.events.reduce((maximum, entry) => Math.max(maximum, entry.sequence), value.eventSequence),
  );
  const memorySequenceRepaired = repairedCounter(memory.map((entry) => entry.id), 'memory:', memorySequence);
  const instanceCounter = repairedCounter(instances.map((entry) => entry.id), ':instance:', value.instanceCounter);
  const checkpointCounter = repairedCounter(checkpoints.map((entry) => entry.id), ':checkpoint:', value.checkpointCounter);

  return structuredClone({
    ...value,
    instances,
    checkpoints,
    memory,
    memorySequence: memorySequenceRepaired,
    autonomousReceipts,
    eventSequence,
    instanceCounter,
    checkpointCounter,
  }) as unknown as NarrativeRuntimeState;
}

export function createEmptyState(): NarrativeRuntimeState {
  return {
    version: 1,
    instances: [],
    checkpoints: [],
    events: [],
    effectReceipts: [],
    eventReceipts: [],
    commandReceipts: [],
    memory: [],
    memorySequence: 0,
    autonomousReceipts: [],
    instanceCounter: 0,
    checkpointCounter: 0,
    eventSequence: 0,
    lastMinute: 0,
  };
}
