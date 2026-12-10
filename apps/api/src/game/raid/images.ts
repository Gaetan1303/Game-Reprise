import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Lust, type LustStage } from '../../../../../packages/lust/src/stages.js';
import { RAIDER_IMAGE } from '../state/definitions.js';
import type { ActiveRaid } from '../state/types.js';

const root = fileURLToPath(new URL('../../../../../images/classes/', import.meta.url));
const scenes = new Map<string, string[]>();

// Only index shipped images. Thumbnails and alternate exports are not scenes.
for (const folder of readdirSync(root, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const files = readdirSync(join(root, folder.name), { recursive: true, encoding: 'utf8' }).sort();
  for (const file of files) {
    const relative = file.replaceAll('\\', '/');
    const match = /^(?:(calm|horny|edging|broken)\/0(?:_[\d_]+)?|acts\/([\w-]+)\/scene(?:_[\d_]*)?)\.(?:png|webp)$/i.exec(relative);
    if (!match) continue;
    const key = folder.name + '/' + (match[1] ?? 'acts/' + match[2]);
    const pool = scenes.get(key) ?? [];
    pool.push('/images/classes/' + folder.name + '/' + relative);
    scenes.set(key, pool);
  }
}

function folderFor(classId: string) {
  return classId === 'sorcerer' ? 'sorceress' : classId;
}

export function stagePortrait(classId: string, stage: LustStage, fallback: string) {
  return scenes.get(folderFor(classId) + '/' + stage)?.[0] ?? fallback;
}

export function actImages(classId: string, act: string) {
  return scenes.get(folderFor(classId) + '/acts/' + act) ?? [];
}

export function raiderActImage(active: ActiveRaid, act: string) {
  return actImages(active.raiderProfileId, act)[0] ??
    raiderStatusImage(active, active.raid.raider.lust, active.raid.raider.maxLust);
}

export function raiderStatusImage(active: ActiveRaid, lust: number, maxLust: number) {
  return stagePortrait(active.raiderProfileId, Lust.of(lust, maxLust).stage, active.raid.raider.image ?? RAIDER_IMAGE);
}

export function residentActImage(portrait: string | null | undefined, stage: LustStage, act: string) {
  const classId = portrait?.match(/^\/images\/classes\/([^/]+)\//)?.[1];
  return (classId && actImages(classId, act)[0]) || residentPortrait(portrait, stage);
}

export function residentPortrait(portrait: string | null | undefined, stage: LustStage) {
  const classId = portrait?.match(/^\/images\/classes\/([^/]+)\//)?.[1];
  return classId && portrait ? stagePortrait(classId, stage, portrait) : portrait ?? null;
}
