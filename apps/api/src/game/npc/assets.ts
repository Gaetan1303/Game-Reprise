import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import type { Dirent } from 'node:fs';

const pnjRoot = fileURLToPath(new URL('../../../../../PNJ/', import.meta.url));
const folders = new Map<string, string>();
const files = new Map<string, string>();
const scenes = new Map<string, { tag: string; url: string }[]>();
const acts = new Map<string, { act: string; url: string }[]>();

const fallbackPortraits: Readonly<Record<string, string>> = {
  seraphine: '/images/classes/priestess/0/calm/0_00001_.png',
  kaede: '/images/classes/knight/0/calm/0_00001_.png',
  olga: '/images/classes/witch/Nouveau dossier/calm/0_00001_.png',
  ino: '/images/classes/thief/0/calm/0_00001_.png',
  olivier: '/images/classes/knight/0/calm/0_00001_.png',
  pretresse: '/images/classes/priestess/0/calm/0_00001_.png',
  receptionist: '/images/classes/priestess/0/calm/0_00001_.png',
  taverniere: '/images/classes/dancer/0/calm/0_00001_.png',
  tsunade: '/images/classes/alchemist/0/calm/0_00001_.png',
  villageoise: '/images/classes/hunter/0/calm/0_00001_.png',
  liane: '/images/classes/priestess/0/calm/0_00001_.png',
  neela: '/images/classes/thief/0/calm/0_00001_.png',
  selyne: '/images/classes/dancer/0/calm/0_00001_.png',
  ysolt: '/images/classes/warrior/0/calm/0_00001_.png',
  kael: '/images/classes/warrior/0/calm/0_00001_.png',
  vaelen: '/images/classes/knight/0/calm/0_00001_.png',
  miri: '/images/classes/alchemist/0/calm/0_00001_.png',
};

/** Classe dont les visuels servent de repli quand le dossier personnel du PNJ est absent. */
const fallbackClassByNpcId: Readonly<Record<string, string>> = {
  seraphine: 'priestess',
  kaede: 'knight',
  olga: 'witch',
  ino: 'thief',
  olivier: 'knight',
  pretresse: 'priestess',
  receptionist: 'priestess',
  taverniere: 'dancer',
  tsunade: 'alchemist',
  villageoise: 'hunter',
  liane: 'priestess',
  neela: 'thief',
  selyne: 'dancer',
  ysolt: 'warrior',
  kael: 'warrior',
  vaelen: 'knight',
  miri: 'alchemist',
};

const fallbackActs: Readonly<Record<string, readonly { act: string; url: string }[]>> = {
  villageoise: [{ act: 'oral', url: '/images/classes/hunter/0/calm/0_00001_.png' }],
  receptionist: [{ act: 'oral', url: '/images/classes/priestess/0/calm/0_00001_.png' }],
};

const classImageRoot = fileURLToPath(new URL('../../../../../images/classes/', import.meta.url));

const ACT_TAGS: Readonly<Record<string, string>> = {
  deepthroat: 'oral', facefuck: 'oral', irrumatio: 'oral', blowbang: 'oral', cunnilingus: 'oral',
  paizuri: 'breast', tits: 'breast', anal: 'anal', doggy: 'vaginal', creampie: 'cum',
  bukkake: 'cum', shibari: 'bondage', blindfold: 'bondage', collar: 'bondage', kiss: 'kiss',
};

function normalized(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tagTokens(filename: string) {
  return normalized(filename.replace(/\.[^.]+$/, '').replace(/\d+/g, ' '))
    .split(/[^a-z]+/).filter((token) => token.length > 1);
}

function registerNpc(folder: string, npcId = folder === 'Pretresse' ? 'pretresse' : normalized(folder)) {
  folders.set(npcId, folder);
  const root = join(pnjRoot, folder);
  for (const section of ['calm', 'horny', 'edging', 'broken', 'acts']) {
    const sectionPath = join(root, section);
    let entries: string[];
    try { entries = readdirSync(sectionPath).sort(); } catch { continue; }
    for (const filename of entries) {
      if (!/\.(png|webp)$/i.test(filename)) continue;
      const absolute = join(sectionPath, filename);
      try { if (!statSync(absolute).isFile()) continue; } catch { continue; }
      const encodedFolder = folder.split('/').map(encodeURIComponent).join('/');
      const url = `/pnj-assets/${encodedFolder}/${section}/${encodeURIComponent(filename)}`;
      files.set(`${folder}/${section}/${filename}`, absolute);
      if (section !== 'acts') continue;

      const tokens = tagTokens(filename);
      const filtered = tokens.filter((token) => !['scene', 'profile', 'image'].includes(token));
      for (const token of filtered) {
        const bucket = scenes.get(npcId) ?? [];
        bucket.push({ tag: token, url });
        scenes.set(npcId, bucket);
      }
      const act = filtered.map((token) => ACT_TAGS[token] ?? token).find((token) =>
        ['oral', 'vaginal', 'anal', 'breast', 'bondage', 'cum', 'kiss', 'tease', 'hypnosis'].includes(token));
      if (act) {
        const bucket = acts.get(npcId) ?? [];
        if (!bucket.some((item) => item.act === act)) bucket.push({ act, url });
        acts.set(npcId, bucket);
      }
    }
  }
}

try {
  for (const entry of readdirSync(pnjRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    registerNpc(entry.name);
    if (entry.name.toLowerCase() === 'taimanin') {
      for (const randomGroup of readdirSync(join(pnjRoot, entry.name), { withFileTypes: true })) {
        if (randomGroup.isDirectory()) {
          registerNpc(`${entry.name}/${randomGroup.name}`, `${normalized(entry.name)}-${normalized(randomGroup.name)}`);
        }
      }
    }
  }
} catch {
  // Personal PNJ folders are optional. Core/class assets remain usable.
}

function folderFor(npcId: string) {
  return folders.get(normalized(npcId));
}

/** Scènes de repli issues des dossiers de classes quand le PNJ n'a pas d'assets personnels. */
function classFallbackActs(npcId: string): { act: string; url: string }[] {
  const fallbackClass = fallbackClassByNpcId[normalized(npcId)];
  if (fallbackClass === undefined) return [];
  const variant = classImageVariant(fallbackClass);
  if (variant === null) return [];
  const actsRoot = join(classImageRoot, fallbackClass, variant, 'acts');
  let entries: Dirent[];
  try { entries = readdirSync(actsRoot, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name)); } catch { return []; }
  const result: { act: string; url: string }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    let sceneFiles: string[];
    try {
      sceneFiles = readdirSync(join(actsRoot, entry.name))
        .filter((name) => /^scene.*\.(png|webp)$/i.test(name))
        .sort()
        .slice(0, 2);
    } catch { continue; }
    for (const filename of sceneFiles) {
      result.push({ act: entry.name, url: `/images/classes/${fallbackClass}/${encodeURIComponent(variant)}/acts/${encodeURIComponent(entry.name)}/${encodeURIComponent(filename)}` });
    }
  }
  return result;
}

/** Variant de visuels d'une classe (ex. « 0 » pour la reproduction) ; « 0 » est préféré, sinon le premier dossier trié. */
function classImageVariant(fallbackClass: string): string | null {
  let entries: Dirent[];
  try { entries = readdirSync(join(classImageRoot, fallbackClass), { withFileTypes: true }); } catch { return null; }
  const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  if (folders.length === 0) return null;
  return folders.includes('0') ? '0' : folders[0];
}

export function npcPortrait(npcId: string) {
  const fallback = fallbackPortraits[normalized(npcId)];
  const folder = folderFor(npcId);
  if (!folder) return fallback ?? null;
  let calmFiles: string[];
  try { calmFiles = readdirSync(join(pnjRoot, folder, 'calm')); } catch { return fallback ?? null; }
  const portrait = calmFiles.filter((name) => /^0.*\.(png|webp)$/i.test(name)).sort()[0];
  return portrait
    ? `/pnj-assets/${folder.split('/').map(encodeURIComponent).join('/')}/calm/${encodeURIComponent(portrait)}`
    : fallback ?? null;
}

export function npcActScenes(npcId: string) {
  const id = normalized(npcId);
  return acts.get(id) ?? fallbackActs[id] ?? classFallbackActs(id);
}

/** Returns any scene whose filename contains one of the requested tags. */
export function npcScenesByTags(npcId: string, tags: readonly string[]) {
  const wanted = new Set(tags.map(normalized));
  const seen = new Set<string>();
  return (scenes.get(normalized(npcId)) ?? []).filter(({ tag, url }) => {
    if (!wanted.has(tag) || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

export function readNpcAsset(folder: string, section: string, filename: string) {
  if (!['calm', 'horny', 'edging', 'broken', 'acts'].includes(section)) return null;
  return files.get(`${folder}/${section}/${filename}`) ?? null;
}

export function npcAssetContentType(filename: string) {
  return extname(filename).toLowerCase() === '.webp' ? 'image/webp' : 'image/png';
}
