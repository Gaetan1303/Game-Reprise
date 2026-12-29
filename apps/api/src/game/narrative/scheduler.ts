import type { DeadlinePolicy, NarrativeInstance, WaitState } from './types.js';
import { NARRATIVE_LIMITS } from './types.js';
import * as state from './state.js';
import { advance, abandon } from './engine.js';

export interface DueDeadline {
  instance: NarrativeInstance;
  wait: WaitState;
  deadline: number;
  priority: number;
}

function dueDeadlines(minute: number): DueDeadline[] {
  return state.listWaitingInstances().flatMap((instance) => {
    const wait = instance.wait;
    if (wait === null || wait.deadline === undefined || wait.deadline > minute) return [];
    if (instance.status !== 'active' && instance.status !== 'waiting') return [];
    return [{
      instance,
      wait,
      deadline: wait.deadline,
      priority: wait.priority ?? 0,
    }];
  }).sort((left, right) =>
    left.deadline - right.deadline ||
    left.priority - right.priority ||
    left.instance.id.localeCompare(right.instance.id));
}

function expire(instance: NarrativeInstance, policy: DeadlinePolicy, minute: number): void {
  const wait = instance.wait;
  if (wait === null) return;
  state.setNarrativeMinute(minute);
  const receiptKey = `deadline:${instance.id}:${instance.revision}:${wait.deadline}:${wait.correlationId}`;
  if (state.hasEffectReceipt(receiptKey)) return;

  if (policy === 'continue') {
    if (instance.status === 'waiting') state.updateInstanceStatus(instance.id, 'active');
    state.setInstanceWait(instance.id, null);
    advance({ instanceId: instance.id, revision: instance.revision, minute });
  } else if (policy === 'abandon') {
    abandon({ instanceId: instance.id, revision: instance.revision });
    state.setInstanceWait(instance.id, null);
  } else {
    state.updateInstanceStatus(instance.id, 'failed');
    state.setInstanceWait(instance.id, null);
    state.incrementRevision(instance.id);
    state.saveInstance(instance);
  }
  state.recordEffectReceipt(receiptKey);
}

/**
 * Traite les échéances franchies dans l’ordre `(minute, priorité, instanceId)`.
 * L’action qui se termine à la même minute est déjà résolue par l’appelant ;
 * les échéances de cette minute sont donc traitées ensuite.
 */
export function processDeadlines(minute: number): string[] {
  if (!Number.isSafeInteger(minute) || minute < 0) {
    throw new TypeError('La minute du scheduler narratif est invalide.');
  }
  const processed: string[] = [];
  let cascade = 0;
  while (true) {
    const due = dueDeadlines(minute);
    const next = due[0];
    if (next === undefined) break;
    cascade += 1;
    if (cascade > NARRATIVE_LIMITS.maxEventCascade) {
      throw new Error('Cascade d’échéances narratives trop profonde.');
    }
    const wait = next.instance.wait;
    if (wait === null) continue;
    const receiptKey = `deadline:${next.instance.id}:${next.instance.revision}:${wait.deadline}:${wait.correlationId}`;
    expire(next.instance, wait.onDeadline ?? 'fail', wait.deadline!);
    processed.push(receiptKey);
  }
  state.setNarrativeMinute(minute);
  return processed;
}
