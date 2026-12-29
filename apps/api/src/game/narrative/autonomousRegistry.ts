import type { AutonomousEventTemplate } from './types.js';

const templates = new Map<string, AutonomousEventTemplate>();

export function registerAutonomousTemplate(template: AutonomousEventTemplate): void {
  if (!Number.isSafeInteger(template.version) || template.version < 1) {
    throw new TypeError(`Version de template autonome invalide : ${template.id}.`);
  }
  if (template.eventType.length === 0 || template.correlationId.length === 0) {
    throw new TypeError(`Template autonome incomplet : ${template.id}.`);
  }
  if (template.cooldownMinutes !== undefined &&
    (!Number.isSafeInteger(template.cooldownMinutes) || template.cooldownMinutes < 0)) {
    throw new TypeError(`Cooldown de template autonome invalide : ${template.id}.`);
  }
  if (template.maxRepeats !== undefined &&
    (!Number.isSafeInteger(template.maxRepeats) || template.maxRepeats < 1)) {
    throw new TypeError(`Limite de répétition invalide : ${template.id}.`);
  }
  const existing = templates.get(template.id);
  if (existing && existing.version >= template.version) {
    throw new Error(`Template autonome "${template.id}" déjà enregistré en version ${existing.version}.`);
  }
  templates.set(template.id, structuredClone(template));
}

export function listAutonomousTemplates(): AutonomousEventTemplate[] {
  return [...templates.values()]
    .sort((left, right) => (right.priority ?? 0) - (left.priority ?? 0) || left.id.localeCompare(right.id))
    .map((template) => structuredClone(template));
}

export function clearAutonomousTemplates(): void {
  templates.clear();
}
