import type {
  NarrativeInstance,
  NarrativeCheckpoint,
  NarrativeStatus,
  Scalar,
  Ref,
  StackFrame,
  WaitState,
} from './types.js';

/**
 * Gestion de l'état des instances narratives en mémoire.
 * En V1, stockage en mémoire ; la persistance viendra au lot 2.
 * Référence : NARRATIVE.md sections 5 et 10.
 */

const instances = new Map<string, NarrativeInstance>();
const checkpoints = new Map<string, NarrativeCheckpoint>();

let instanceCounter = 0;
let checkpointCounter = 0;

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
  variables: Record<string, Scalar>;
  bindings: Record<string, Ref>;
  createdAt: number;
}): NarrativeInstance {
  const instance: NarrativeInstance = {
    id: params.id,
    scenarioId: params.scenarioId,
    scenarioVersion: params.scenarioVersion,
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
  instance.updatedAt = Date.now();
  instances.set(instance.id, instance);
}

export function deleteInstance(id: string): boolean {
  return instances.delete(id);
}

export function listInstancesByScenario(scenarioId: string): NarrativeInstance[] {
  return [...instances.values()].filter((i) => i.scenarioId === scenarioId);
}

export function listActiveInstances(): NarrativeInstance[] {
  return [...instances.values()].filter((i) => i.status === 'active' || i.status === 'waiting');
}

export function updateInstanceStatus(id: string, status: NarrativeStatus): void {
  const instance = getInstanceOrThrow(id);
  instance.status = status;
  instance.updatedAt = Date.now();
}

export function setInstanceWait(id: string, wait: WaitState | null): void {
  const instance = getInstanceOrThrow(id);
  instance.wait = wait;
  instance.updatedAt = Date.now();
}

export function pushStackFrame(id: string, frame: StackFrame): void {
  const instance = getInstanceOrThrow(id);
  instance.stack.push(frame);
  instance.updatedAt = Date.now();
}

export function popStackFrame(id: string): StackFrame | undefined {
  const instance = getInstanceOrThrow(id);
  const frame = instance.stack.pop();
  instance.updatedAt = Date.now();
  return frame;
}

export function incrementVisit(id: string): number {
  const instance = getInstanceOrThrow(id);
  instance.visit += 1;
  instance.updatedAt = Date.now();
  return instance.visit;
}

export function incrementRevision(id: string): number {
  const instance = getInstanceOrThrow(id);
  instance.revision += 1;
  instance.updatedAt = Date.now();
  return instance.revision;
}

export function setVariable(id: string, key: string, value: Scalar): void {
  const instance = getInstanceOrThrow(id);
  instance.variables[key] = value;
  instance.updatedAt = Date.now();
}

export function saveCheckpoint(checkpoint: NarrativeCheckpoint): void {
  checkpoints.set(checkpoint.id, checkpoint);
  const instance = instances.get(checkpoint.instanceId);
  if (instance) {
    instance.checkpointId = checkpoint.id;
    instance.updatedAt = Date.now();
  }
}

export function getCheckpoint(id: string): NarrativeCheckpoint | undefined {
  return checkpoints.get(id);
}

export function getLatestCheckpoint(instanceId: string): NarrativeCheckpoint | undefined {
  const all = [...checkpoints.values()].filter((c) => c.instanceId === instanceId);
  if (all.length === 0) return undefined;
  return all.sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function clearAll(): void {
  instances.clear();
  checkpoints.clear();
  instanceCounter = 0;
  checkpointCounter = 0;
}
