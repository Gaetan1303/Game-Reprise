import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import type { Dirent } from 'node:fs';

/** Racine des visuels de classes partagés (`images/classes/`). */
export const classImageRoot = fileURLToPath(new URL('../../../../../images/classes/', import.meta.url));

/** Dossier de profile d'une classe (« sorcerer » est servi par les visuels « sorceress »). */
export function classProfileFolder(classId: string): string {
  return classId === 'sorcerer' ? 'sorceress' : classId;
}

/** Variants de visuels disponibles pour une classe (dossiers : « 0 », « 1 », …). */
function scanVariants(classId: string): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(join(classImageRoot, classProfileFolder(classId)), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}

const availableVariants = new Map<string, string[]>();
for (const entry of readdirSync(classImageRoot, { withFileTypes: true })) {
  if (entry.isDirectory()) availableVariants.set(entry.name, scanVariants(entry.name));
}

export function classImageVariants(classId: string): string[] {
  return [...(availableVariants.get(classProfileFolder(classId)) ?? [])];
}

/** Variant préféré d'une classe : « 0 » quand il existe, sinon le premier dossier trié, sinon « 0 » par convention. */
export function preferredClassVariant(classId: string, requested?: string): string {
  const available = classImageVariants(classId);
  if (requested !== undefined && available.includes(requested)) return requested;
  return available.includes('0') ? '0' : available[0] ?? '0';
}
