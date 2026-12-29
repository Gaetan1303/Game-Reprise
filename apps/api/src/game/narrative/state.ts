import type {
  DomainEvent,
  NarrativeCheckpoint,
  NarrativeCommandReceipt,
  NarrativeInstance,
  NarrativeAutonomousReceipt,
  NarrativeMemoryEntry,
  NarrativeRuntimeState,
  NarrativeStatus,
  Ref,
  Scalar,
  StackFrame,
  WaitState,
} from './types.js';
import { NARRATIVE_LIMITS } from './types.js';

/**
 * Stockage du runtime narratif. Le store par défaut conserve l’API du lot 1 ;
 * `exportNarrativeState`/`restoreNarrativeState` permettent de le brancher sur
 * le GameState sans partager d’instances entre deux parties.
 */

const instances = new Map<string, NarrativeInstance>();
const checkpoints = new Map<string, NarrativeCheckpoint>();
const events: DomainEvent[] = [];
const effectReceipts: string[] = [];
const eventReceipts: string[] = [];
const commandReceipts: NarrativeCommandReceipt[] = [];
const memory: NarrativeMemoryEntry[] = [];
const memoryBySubject = new Map<string, Set<NarrativeMemoryEntry>>();
const memoryByType = new Map<string, Set<NarrativeMemoryEntry>>();
const memoryByInstance = new Map<string, Set<NarrativeMemoryEntry>>();
const autonomousReceipts: NarrativeAutonomousReceipt[] = [];

let instanceCounter = 0;
let memorySequence = 0;
let checkpointCounter = 0;
let eventSequence = 0;
let lastMinute = 0;
let clockMinute = 0;

export function createEmptyNarrativeRuntimeState(): NarrativeRuntimeState {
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

export function setNarrativeMinute(minute: number): void {
  if (!Number.isSafeInteger(minute) || minute < 0) {
    throw new TypeError('La minute narrative doit être un entier positif.');
  }
  clockMinute = minute;
}

function touch(instance: NarrativeInstance): void {
  instance.updatedAt = clockMinute;
}

export function generateInstanceId(scenarioId: string): string {
  instanceCounter += 1;
  return `${scenarioId}:instance:${instanceCounter}`;
}

export function generateCheckpointId(instanceId: string): string {
  checkpointCounter += 1;
  return `${instanceId}:checkpoint:${checkpointCounter}`;
}

export function createInstance(params: {
  id: string;
  scenarioId: string;
  scenarioVersion: number;
  nodeId: string;
  graphId?: string;
  variables: Record<string, Scalar>;
  bindings: Record<string, Ref>;
  createdAt: number;
}): NarrativeInstance {
  const instance: NarrativeInstance = {
    id: params.id,
    scenarioId: params.scenarioId,
    scenarioVersion: params.scenarioVersion,
    graphId: params.graphId ?? params.scenarioId,
    revision: 0,
    status: 'active',
    nodeId: params.nodeId,
    visit: 0,
    variables: { ...params.variables },
    bindings: { ...params.bindings },
    stack: [],
    wait: null,
    checkpointId: null,
    createdAt: params.createdAt,
    updatedAt: params.createdAt,
  };
  instances.set(instance.id, instance);
  return instance;
}

export function getInstance(id: string): NarrativeInstance | undefined {
  return instances.get(id);
}

export function getInstanceOrThrow(id: string): NarrativeInstance {
  const instance = instances.get(id);
  if (!instance) throw new Error(`Instance narrative inconnue : "${id}".`);
  return instance;
}

export function saveInstance(instance: NarrativeInstance): void {
  touch(instance);
  instances.set(instance.id, instance);
}

export function deleteInstance(id: string): boolean {
  return instances.delete(id);
}

export function listInstancesByScenario(scenarioId: string): NarrativeInstance[] {
  return [...instances.values()].filter((instance) => instance.scenarioId === scenarioId);
}

export function listInstances(): NarrativeInstance[] {
  return [...instances.values()];
}

export function listActiveInstances(): NarrativeInstance[] {
  return [...instances.values()].filter((instance) => instance.status === 'active' || instance.status === 'waiting');
}

export function listWaitingInstances(): NarrativeInstance[] {
  return [...instances.values()].filter((instance) => instance.wait !== null);
}

export function updateInstanceStatus(id: string, status: NarrativeStatus): void {
  const instance = getInstanceOrThrow(id);
  instance.status = status;
  touch(instance);
}

export function setInstanceWait(id: string, wait: WaitState | null): void {
  const instance = getInstanceOrThrow(id);
  instance.wait = wait;
  touch(instance);
}

export function pushStackFrame(id: string, frame: StackFrame): void {
  const instance = getInstanceOrThrow(id);
  instance.stack.push(frame);
  touch(instance);
}

export function popStackFrame(id: string): StackFrame | undefined {
  const instance = getInstanceOrThrow(id);
  const frame = instance.stack.pop();
  touch(instance);
  return frame;
}

export function incrementVisit(id: string): number {
  const instance = getInstanceOrThrow(id);
  instance.visit += 1;
  touch(instance);
  return instance.visit;
}

export function incrementRevision(id: string): number {
  const instance = getInstanceOrThrow(id);
  instance.revision += 1;
  touch(instance);
  return instance.revision;
}

export function setVariable(id: string, key: string, value: Scalar): void {
  const instance = getInstanceOrThrow(id);
  instance.variables[key] = value;
  touch(instance);
}

export function compactCheckpoints(limit = NARRATIVE_LIMITS.maxCheckpoints): NarrativeCheckpoint[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('La limite de checkpoints narratifs doit être un entier positif.');
  }
  const removed: NarrativeCheckpoint[] = [];
  while (checkpoints.size > limit) {
    const oldest = [...checkpoints.values()].sort((left, right) =>
      left.createdAt - right.createdAt || left.id.localeCompare(right.id))[0];
    if (!oldest) break;
    checkpoints.delete(oldest.id);
    removed.push(structuredClone(oldest));
    for (const instance of instances.values()) {
      if (instance.checkpointId !== oldest.id) continue;
      instance.checkpointId = getLatestCheckpoint(instance.id)?.id ?? null;
      touch(instance);
    }
  }
  return removed;
}

export function saveCheckpoint(checkpoint: NarrativeCheckpoint): void {
  checkpoints.set(checkpoint.id, checkpoint);
  const instance = instances.get(checkpoint.instanceId);
  if (instance) {
    instance.checkpointId = checkpoint.id;
    touch(instance);
  }
  compactCheckpoints();
}

export function getCheckpoint(id: string): NarrativeCheckpoint | undefined {
  return checkpoints.get(id);
}

export function getLatestCheckpoint(instanceId: string): NarrativeCheckpoint | undefined {
  const all = [...checkpoints.values()].filter((checkpoint) => checkpoint.instanceId === instanceId);
  if (all.length === 0) return undefined;
  return all.sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id))[0];
}

export function nextEventSequence(): number {
  eventSequence += 1;
  return eventSequence;
}

export function appendEvent(event: DomainEvent): void {
  if (events.some((candidate) => candidate.id === event.id)) return;
  events.push(event);
  if (events.length > NARRATIVE_LIMITS.maxEventHistory) {
    events.splice(0, events.length - NARRATIVE_LIMITS.maxEventHistory);
  }
}

export function hasEvent(eventId: string): boolean {
  return events.some((event) => event.id === eventId);
}

export function getEvent(eventId: string): DomainEvent | undefined {
  return events.find((event) => event.id === eventId);
}

export function listEvents(): DomainEvent[] {
  return events.map((event) => structuredClone(event));
}

export function getLastMinute(): number {
  return lastMinute;
}

export function setLastMinute(minute: number): void {
  if (!Number.isSafeInteger(minute) || minute < 0) {
    throw new TypeError('La minute narrative doit être un entier positif.');
  }
  lastMinute = minute;
  clockMinute = minute;
}

export function hasEffectReceipt(key: string): boolean {
  return effectReceipts.includes(key);
}

export function recordEffectReceipt(key: string): void {
  if (hasEffectReceipt(key)) return;
  effectReceipts.push(key);
  if (effectReceipts.length > NARRATIVE_LIMITS.maxEffectReceipts) {
    effectReceipts.splice(0, effectReceipts.length - NARRATIVE_LIMITS.maxEffectReceipts);
  }
}

export function hasEventReceipt(key: string): boolean {
  return eventReceipts.includes(key);
}

export function recordEventReceipt(key: string): void {
  if (hasEventReceipt(key)) return;
  eventReceipts.push(key);
  if (eventReceipts.length > NARRATIVE_LIMITS.maxEffectReceipts) {
    eventReceipts.splice(0, eventReceipts.length - NARRATIVE_LIMITS.maxEffectReceipts);
  }
}

export function findCommandReceipt(requestId: string): NarrativeCommandReceipt | undefined {
  return commandReceipts.find((receipt) => receipt.requestId === requestId);
}

export function recordCommandReceipt(receipt: NarrativeCommandReceipt): void {
  commandReceipts.push(receipt);
  if (commandReceipts.length > NARRATIVE_LIMITS.maxCommandReceipts) {
    commandReceipts.splice(0, commandReceipts.length - NARRATIVE_LIMITS.maxCommandReceipts);
  }
}

export interface NarrativeMemoryFilter {
  subject?: string;
  type?: string;
  instanceId?: string;
  visibility?: NarrativeMemoryEntry['visibility'];
  confirmed?: boolean;
}

function addMemoryIndex(index: Map<string, Set<NarrativeMemoryEntry>>, key: string, entry: NarrativeMemoryEntry): void {
  const entries = index.get(key) ?? new Set<NarrativeMemoryEntry>();
  entries.add(entry);
  index.set(key, entries);
}

function rebuildMemoryIndexes(): void {
  memoryBySubject.clear();
  memoryByType.clear();
  memoryByInstance.clear();
  for (const entry of memory) {
    addMemoryIndex(memoryBySubject, entry.subject, entry);
    addMemoryIndex(memoryByType, entry.type, entry);
    if (entry.source.instanceId) addMemoryIndex(memoryByInstance, entry.source.instanceId, entry);
  }
}

function memoryMatches(entry: NarrativeMemoryEntry, filter: NarrativeMemoryFilter): boolean {
  if (filter.subject !== undefined && entry.subject !== filter.subject) return false;
  if (filter.type !== undefined && entry.type !== filter.type) return false;
  if (filter.instanceId !== undefined && entry.source.instanceId !== filter.instanceId) return false;
  if (filter.visibility !== undefined && entry.visibility !== filter.visibility) return false;
  if (filter.confirmed !== undefined) {
    const confirmed = entry.facts.length > 0 && entry.facts.every((fact) => fact.confirmed);
    if (confirmed !== filter.confirmed) return false;
  }
  return true;
}

export function recordNarrativeMemory(entry: NarrativeMemoryEntry): NarrativeMemoryEntry {
  const recorded = structuredClone(entry);
  const existing = memory.find((candidate) => candidate.id === recorded.id);
  if (existing) {
    Object.assign(existing, recorded);
  } else {
    memory.push(recorded);
  }
  memory.sort((left, right) => left.minute - right.minute || left.id.localeCompare(right.id));
  compactNarrativeMemory();
  rebuildMemoryIndexes();
  return structuredClone(recorded);
}

export function listNarrativeMemory(filter: NarrativeMemoryFilter = {}): NarrativeMemoryEntry[] {
  let candidates = memory;
  if (filter.subject !== undefined) candidates = [...(memoryBySubject.get(filter.subject) ?? [])];
  else if (filter.type !== undefined) candidates = [...(memoryByType.get(filter.type) ?? [])];
  else if (filter.instanceId !== undefined) candidates = [...(memoryByInstance.get(filter.instanceId) ?? [])];
  return candidates.filter((entry) => memoryMatches(entry, filter)).map((entry) => structuredClone(entry));
}

export function getNarrativeMemory(id: string): NarrativeMemoryEntry | undefined {
  const entry = memory.find((candidate) => candidate.id === id);
  return entry ? structuredClone(entry) : undefined;
}

export function compactNarrativeMemory(limit = NARRATIVE_LIMITS.maxMemoryEntries): NarrativeMemoryEntry[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('La limite de mémoire narrative doit être un entier positif.');
  }
  const removed = memory.splice(0, Math.max(0, memory.length - limit));
  rebuildMemoryIndexes();
  return removed.map((entry) => structuredClone(entry));
}

export function nextMemorySequence(): number {
  memorySequence += 1;
  return memorySequence;
}

export function getAutonomousReceipt(templateId: string): NarrativeAutonomousReceipt | undefined {
  const receipt = autonomousReceipts.find((candidate) => candidate.templateId === templateId);
  return receipt ? structuredClone(receipt) : undefined;
}

export function recordAutonomousReceipt(receipt: NarrativeAutonomousReceipt): void {
  const index = autonomousReceipts.findIndex((candidate) => candidate.templateId === receipt.templateId);
  const clone = structuredClone(receipt);
  if (index >= 0) autonomousReceipts[index] = clone;
  else autonomousReceipts.push(clone);
  autonomousReceipts.sort((left, right) => left.templateId.localeCompare(right.templateId));
}

export function exportNarrativeState(): NarrativeRuntimeState {
  return structuredClone({
    version: 1 as const,
    instances: [...instances.values()],
    checkpoints: [...checkpoints.values()],
    events,
    effectReceipts,
    eventReceipts,
    commandReceipts,
    memory,
    memorySequence,
    autonomousReceipts,
    instanceCounter,
    checkpointCounter,
    eventSequence,
    lastMinute,
  });
}

export function restoreNarrativeState(snapshot: NarrativeRuntimeState): void {
  instances.clear();
  checkpoints.clear();
  events.length = 0;
  effectReceipts.length = 0;
  eventReceipts.length = 0;
  commandReceipts.length = 0;
  memory.length = 0;
  autonomousReceipts.length = 0;
  for (const instance of snapshot.instances) instances.set(instance.id, structuredClone(instance));
  for (const checkpoint of snapshot.checkpoints) checkpoints.set(checkpoint.id, structuredClone(checkpoint));
  events.push(...structuredClone(snapshot.events));
  effectReceipts.push(...snapshot.effectReceipts);
  eventReceipts.push(...snapshot.eventReceipts);
  commandReceipts.push(...structuredClone(snapshot.commandReceipts));
  memory.push(...structuredClone(snapshot.memory));
  rebuildMemoryIndexes();
  autonomousReceipts.push(...structuredClone(snapshot.autonomousReceipts));
  memorySequence = snapshot.memorySequence;
  instanceCounter = snapshot.instanceCounter;
  checkpointCounter = snapshot.checkpointCounter;
  eventSequence = snapshot.eventSequence;
  lastMinute = snapshot.lastMinute;
  clockMinute = snapshot.lastMinute;
}

export function clearAll(): void {
  instances.clear();
  checkpoints.clear();
  events.length = 0;
  effectReceipts.length = 0;
  eventReceipts.length = 0;
  commandReceipts.length = 0;
  memory.length = 0;
  autonomousReceipts.length = 0;
  rebuildMemoryIndexes();
  instanceCounter = 0;
  memorySequence = 0;
  checkpointCounter = 0;
  eventSequence = 0;
  lastMinute = 0;
  clockMinute = 0;
}
