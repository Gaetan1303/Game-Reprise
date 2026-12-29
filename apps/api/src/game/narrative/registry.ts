import type { ScenarioDefinition } from './types.js';

/**
 * Registre des définitions de scénarios narratifs.
 * Les scénarios sont versionnés indépendamment du format de sauvegarde.
 * Référence : NARRATIVE.md section 5.
 */

interface RegistryEntry {
  definition: ScenarioDefinition;
  registeredAt: number;
}

const entries = new Map<string, RegistryEntry>();

export function registerScenario(definition: ScenarioDefinition): void {
  const existing = entries.get(definition.id);
  if (existing && existing.definition.version >= definition.version) {
    throw new Error(
      `Scénario "${definition.id}" déjà enregistré en version ${existing.definition.version}.`,
    );
  }
  entries.set(definition.id, {
    definition,
    registeredAt: Date.now(),
  });
}

export function getScenario(id: string, version?: number): ScenarioDefinition | undefined {
  const entry = entries.get(id);
  if (!entry) return undefined;
  if (version !== undefined && entry.definition.version !== version) return undefined;
  return entry.definition;
}

export function getLatestScenario(id: string): ScenarioDefinition | undefined {
  return entries.get(id)?.definition;
}

export function listScenarios(): ScenarioDefinition[] {
  return [...entries.values()].map((e) => e.definition);
}

export function unregisterScenario(id: string): boolean {
  return entries.delete(id);
}

export function clearRegistry(): void {
  entries.clear();
}

export function scenarioExists(id: string): boolean {
  return entries.has(id);
}
