import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Lust, type LustStage } from '../../../../../packages/lust/src/stages.js';
import { RAIDER_IMAGE } from '../state/definitions.js';
import { classImageVariants, classProfileFolder } from '../assets/classes.js';
import { imageTagsForAct, slaveSceneRank } from '../assets/actTags.js';
import type { ActiveRaid } from '../state/types.js';

const root = fileURLToPath(new URL('../../../../../images/classes/', import.meta.url));
const scenes = new Map<string, string[]>();
const variants = new Map<string, string[]>();

// Only index shipped images. Thumbnails and alternate exports are not scenes.
for (const folder of readdirSync(root, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const files = readdirSync(join(root, folder.name), { recursive: true, encoding: 'utf8' }).sort();
  for (const file of files) {
    const relative = file.replaceAll('\\', '/');
    const status = /^(?:([^/]+)\/)?(calm|horny|edging|broken)\/0(?:_[\d_]+)?\.(?:png|webp)$/i.exec(relative);
    const act = /^(?:([^/]+)\/)?acts\/([\w-]+)\/([^/]+)\.webp$/i.exec(relative);
    if (!status && (!act || /^(?:thumb|profile)/i.test(act[3] ?? ''))) continue;
    const variant = (status?.[1] ?? act?.[1]) ?? '0';
    const profileVariants = variants.get(folder.name) ?? [];
    if (!profileVariants.includes(variant)) {
      profileVariants.push(variant);
      profileVariants.sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
      variants.set(folder.name, profileVariants);
    }
    const key = folder.name + '/' + variant + '/' + (status?.[2] ?? 'acts/' + act?.[2]);
    const pool = scenes.get(key) ?? [];
    pool.push('/images/classes/' + folder.name + '/' + relative);
    scenes.set(key, pool);
  }
}

export function stagePortrait(classId: string, stage: LustStage, fallback: string) {
  return stagePortraitForVariant(classId, stage, fallback);
}

function preferredVariant(classId: string, requested?: string) {
  classId = classProfileFolder(classId);
  const indexed = variants.get(classId) ?? [];
  const allVariants = indexed.length > 0 ? indexed : classImageVariants(classId);
  const portraitVariants = allVariants.filter(variant =>
    (['calm', 'horny', 'edging', 'broken'] as const).some(stage => scenes.has(`${classId}/${variant}/${stage}`)));
  const available = portraitVariants.length > 0 ? portraitVariants : allVariants;
  return requested && available.includes(requested)
    ? requested
    : available.includes('0') ? '0' : available[0] ?? '0';
}

export function classVariantIds(classId: string) {
  const folder = classProfileFolder(classId);
  const indexed = variants.get(folder) ?? [];
  const available = indexed.length > 0 ? indexed : classImageVariants(folder);
  // Any portrait stage can establish the identity. Act-only variants cannot.
  const portraits = available.filter(variant =>
    (['calm', 'horny', 'edging', 'broken'] as const).some(stage => scenes.has(`${folder}/${variant}/${stage}`)));
  return [...(portraits.length > 0 ? portraits : available)];
}

export function classVariantFromPortrait(portrait: string | null | undefined) {
  return portrait?.match(/^\/images\/classes\/[^/]+\/([^/]+)\/(?:calm|horny|edging|broken|acts)\//i)?.[1];
}

export function stagePortraitForVariant(classId: string, stage: LustStage, fallback: string, variantId?: string) {
  const folder = classProfileFolder(classId);
  const selected = preferredVariant(classId, variantId);
  return resolveStagePortraitFromScenes(scenes, folder, selected, stage, fallback);
}

/** Use this class and variant's existing portrait when a requested state is missing. */
export function resolveStagePortraitFromScenes(
  catalog: ReadonlyMap<string, readonly string[]>,
  classId: string,
  variantId: string,
  stage: LustStage,
  fallback: string,
): string {
  const atStage = catalog.get(`${classId}/${variantId}/${stage}`)?.[0];
  if (atStage) return atStage;
  const calm = catalog.get(`${classId}/${variantId}/calm`)?.[0];
  if (calm) return calm;
  for (const availableStage of ['horny', 'edging', 'broken'] as const) {
    const portrait = catalog.get(`${classId}/${variantId}/${availableStage}`)?.[0];
    if (portrait) return portrait;
  }
  return fallback;
}

export function actImages(classId: string, act: string, variantId?: string) {
  const folder = classProfileFolder(classId);
  const variant = preferredVariant(classId, variantId);
  for (const tag of imageTagsForAct(act)) {
    const images = scenes.get(`${folder}/${variant}/acts/${tag}`);
    if (images?.length) return images;
  }
  return [];
}

export function raiderActImage(active: ActiveRaid, act: string) {
  return actImages(active.raiderProfileId, act, active.raiderVariantId ?? classVariantFromPortrait(active.raid.raider.image))[0] ??
    raiderStatusImage(active, active.raid.raider.lust, active.raid.raider.maxLust);
}

/**
 * Catalogue complet des scènes d'actes disponibles pour une résidente :
 * tous les dossiers acts/<tag> de sa classe/variante, avec leur première image.
 * Une résidente sans pack renvoie une liste vide (le DTO retombe sur les actes de base).
 */
export function residentSceneCatalog(portrait: string | null | undefined): { tag: string; image: string | null }[] {
  const classId = portrait?.match(/^\/images\/classes\/([^/]+)\//)?.[1];
  if (!classId || !portrait) return [];
  const folder = classProfileFolder(classId);
  const variant = preferredVariant(folder, classVariantFromPortrait(portrait));
  const prefix = `${folder}/${variant}/acts/`;
  const images = new Map<string, string>();
  for (const [key, pool] of scenes) {
    if (!key.startsWith(prefix) || pool.length === 0) continue;
    const tag = key.slice(prefix.length);
    if (!images.has(tag)) images.set(tag, pool[0]!);
  }
  return [...images.keys()]
    .sort((left, right) => slaveSceneRank(left) - slaveSceneRank(right) || left.localeCompare(right))
    .map(tag => ({ tag, image: images.get(tag) ?? null }));
}

/** Stable visual lookup; missing art never changes the encounter outcome. */
export function trapResultImage(active: ActiveRaid, tags: readonly string[]): string {
  const classId = classProfileFolder(active.raiderProfileId);
  const variant = active.raiderVariantId ?? classVariantFromPortrait(active.raid.raider.image) ?? preferredVariant(classId);
  for (const tag of tags) {
    if (!/^[\w-]+$/.test(tag)) continue;
    const image = scenes.get(`${classId}/${variant}/acts/${tag}`)?.[0];
    if (image) return image;
  }
  const stage = Lust.of(active.raid.raider.lust, active.raid.raider.maxLust).stage;
  return resolveStagePortraitFromScenes(scenes, classId, variant, stage, active.raid.raider.image ?? RAIDER_IMAGE);
}

export function raiderStatusImage(active: ActiveRaid, lust: number, maxLust: number) {
  return stagePortraitForVariant(active.raiderProfileId, Lust.of(lust, maxLust).stage, active.raid.raider.image ?? RAIDER_IMAGE,
    active.raiderVariantId ?? classVariantFromPortrait(active.raid.raider.image));
}

export function residentActImage(portrait: string | null | undefined, stage: LustStage, act: string) {
  const classId = portrait?.match(/^\/images\/classes\/([^/]+)\//)?.[1];
  return (classId && actImages(classId, act, classVariantFromPortrait(portrait))[0]) || residentPortrait(portrait, stage);
}

export function residentPortrait(portrait: string | null | undefined, stage: LustStage) {
  const classId = portrait?.match(/^\/images\/classes\/([^/]+)\//)?.[1];
  return classId && portrait ? stagePortraitForVariant(classId, stage, portrait, classVariantFromPortrait(portrait)) : portrait ?? null;
}
