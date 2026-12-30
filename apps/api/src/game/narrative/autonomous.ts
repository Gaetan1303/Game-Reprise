import type {
  AutonomousBinding,
  AutonomousCondition,
  AutonomousEventTemplate,
  DomainEvent,
  Scalar,
} from './types.js';
import { NARRATIVE_LIMITS } from './types.js';
import * as state from './state.js';
import { publishEvent } from './events.js';
import { isAutonomousTemplateActive, listAutonomousTemplates } from './autonomousRegistry.js';

export interface AutonomousEvaluationContext {
  minute: number;
  trigger: DomainEvent;
}

export function evaluateAutonomousCondition(
  condition: AutonomousCondition,
  context: AutonomousEvaluationContext,
): boolean {
  switch (condition.op) {
    case 'all':
      return condition.args.every((arg) => evaluateAutonomousCondition(arg, context));
    case 'any':
      return condition.args.some((arg) => evaluateAutonomousCondition(arg, context));
    case 'not':
      return !evaluateAutonomousCondition(condition.arg, context);
    case 'event':
      return condition.types.includes(context.trigger.type);
    case 'memory':
      return state.listNarrativeMemory({
        type: condition.type,
        subject: condition.subject,
        confirmed: condition.confirmed,
      }).length > 0;
    case 'minute':
      return (condition.gte === undefined || context.minute >= condition.gte) &&
        (condition.lt === undefined || context.minute < condition.lt);
  }
}

function eventPath(trigger: DomainEvent, path: string): Scalar | undefined {
  let current: unknown = trigger;
  for (const segment of path.split('.')) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, segment)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current === null || ['string', 'number', 'boolean'].includes(typeof current)
    ? current as Scalar
    : undefined;
}

function resolveBinding(
  binding: AutonomousBinding,
  context: AutonomousEvaluationContext,
): Scalar | undefined {
  switch (binding.op) {
    case 'literal':
      return binding.value;
    case 'minute':
      return context.minute;
    case 'event':
      return eventPath(context.trigger, binding.path);
    case 'memory': {
      const entries = state.listNarrativeMemory({
        type: binding.type,
        subject: binding.subject,
        confirmed: binding.confirmed,
      });
      const entry = entries.at(-1);
      const fact = entry?.facts.find((candidate) => candidate.key === binding.fact);
      if (!fact || (binding.confirmed === true && !fact.confirmed)) return undefined;
      return fact.value;
    }
  }
}

function resolveBindings(
  template: AutonomousEventTemplate,
  context: AutonomousEvaluationContext,
): Record<string, Scalar> | undefined {
  const bindings: Record<string, Scalar> = {};
  for (const [key, binding] of Object.entries(template.bindings ?? {})) {
    const value = resolveBinding(binding, context);
    if (value === undefined) return undefined;
    bindings[key] = value;
  }
  return bindings;
}

function resolveCorrelationId(
  template: AutonomousEventTemplate,
  bindings: Record<string, Scalar>,
): string | undefined {
  let missing = false;
  const correlationId = template.correlationId.replace(/{{\s*([\w.-]+)\s*}}/g, (_match, key: string) => {
    const value = bindings[key];
    if (value === undefined) {
      missing = true;
      return '';
    }
    return String(value);
  });
  return missing || correlationId.length === 0 ? undefined : correlationId;
}

function eligible(
  template: AutonomousEventTemplate,
  context: AutonomousEvaluationContext,
): boolean {
  if (template.enabled === false) return false;
  if (!isAutonomousTemplateActive(template)) return false;
  if (template.when && !evaluateAutonomousCondition(template.when, context)) return false;
  const receipt = state.getAutonomousReceipt(template.id);
  if (receipt?.lastMinute === context.minute) return false;
  if (receipt && template.maxRepeats !== undefined && receipt.count >= template.maxRepeats) return false;
  if (receipt && template.cooldownMinutes !== undefined &&
    context.minute - receipt.lastMinute < template.cooldownMinutes) return false;
  return true;
}

/** Émet les templates éligibles dans l’ordre `(priorité descendante, id)`. */
export function emitAutonomousEvents(context: AutonomousEvaluationContext): DomainEvent[] {
  const emitted: DomainEvent[] = [];
  for (const template of listAutonomousTemplates()) {
    if (!eligible(template, context)) continue;
    const bindings = resolveBindings(template, context);
    if (!bindings) continue;
    const correlationId = resolveCorrelationId(template, bindings);
    if (!correlationId) continue;
    if (emitted.length >= NARRATIVE_LIMITS.maxEventCascade) {
      throw new Error('Cascade de templates narratifs autonomes trop profonde.');
    }
    const count = (state.getAutonomousReceipt(template.id)?.count ?? 0) + 1;
    const id = `autonomous:${template.id}:${count}`;
    const event = publishEvent({
      id,
      type: template.eventType,
      correlationId,
      minute: context.minute,
      causationId: context.trigger.id,
      payload: { ...bindings, templateId: template.id, templateVersion: template.version },
    });
    state.recordAutonomousReceipt({
      templateId: template.id,
      lastEventId: event.id,
      lastMinute: context.minute,
      count,
    });
    emitted.push(event);
  }
  return emitted;
}
