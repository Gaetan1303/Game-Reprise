import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, extname, join } from 'node:path';
import type { Dirent } from 'node:fs';
import { classImageRoot, preferredClassVariant } from '../assets/classes.js';
import { stagePortrait } from '../raid/images.js';
import { npcDefinitionById, registerDiscoveredNpc } from '../../../../../packages/content/src/npcs.js';
import type { NpcDefinition } from '../../../../../packages/content/src/npcs.js';

const packagedPnjRoot = fileURLToPath(new URL('../../../../../PNJ', import.meta.url));
const gameRoot = dirname(packagedPnjRoot);
const projectPnjRoot = join(dirname(gameRoot), 'PNJ');
// Le build local suit aussi les ajouts faits dans le dossier PNJ du projet.
const pnjRoot = basename(gameRoot) === 'build' && existsSync(projectPnjRoot) ? projectPnjRoot : packagedPnjRoot;
const folders = new Map<string, string>();
const folderRoots = new Map<string, string>();
const files = new Map<string, string>();
const scenes = new Map<string, { tag: string; url: string }[]>();
const acts = new Map<string, { act: string; url: string }[]>();

const fallbackPortraits: Readonly<Record<string, string>> = {
  seraphine: '/images/classes/priestess/0/calm/0_00001_.webp',
  kaede: '/images/classes/knight/0/calm/0_00001_.webp',
  olga: '/images/classes/witch/Nouveau dossier/calm/0_00001_.webp',
  ino: '/images/classes/thief/0/calm/0_00001_.webp',
  olivier: '/images/classes/knight/0/calm/0_00001_.webp',
  pretresse: '/images/classes/priestess/0/calm/0_00001_.webp',
  receptionist: '/images/classes/priestess/0/calm/0_00001_.webp',
  taverniere: '/images/classes/dancer/0/calm/0_00001_.webp',
  tsunade: '/images/classes/alchemist/0/calm/0_00001_.webp',
  villageoise: '/images/classes/hunter/0/calm/0_00001_.webp',
  liane: '/images/classes/priestess/0/calm/0_00001_.webp',
  neela: '/images/classes/thief/0/calm/0_00001_.webp',
  selyne: '/images/classes/dancer/0/calm/0_00001_.webp',
  ysolt: '/images/classes/warrior/0/calm/0_00001_.webp',
  kael: '/images/classes/warrior/0/calm/0_00001_.webp',
  vaelen: '/images/classes/knight/0/calm/0_00001_.webp',
  miri: '/images/classes/alchemist/0/calm/0_00001_.webp',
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
  villageoise: [{ act: 'oral', url: '/images/classes/hunter/0/calm/0_00001_.webp' }],
  receptionist: [{ act: 'oral', url: '/images/classes/priestess/0/calm/0_00001_.webp' }],
};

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

function registerNpc(folder: string, npcId = folder === 'Pretresse' ? 'pretresse' : normalized(folder), assetRoot = pnjRoot) {
  folders.set(npcId, folder);
  const root = join(assetRoot, folder);
  folderRoots.set(folder, root);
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

function scanNpcFolders(assetRoot: string): void {
  try {
    for (const entry of readdirSync(assetRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue;
      const id = normalized(entry.name);
      if (!folders.has(id)) registerNpc(entry.name, id, assetRoot);
      if (entry.name.toLowerCase() === 'taimanin') {
        for (const randomGroup of readdirSync(join(assetRoot, entry.name), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!randomGroup.isDirectory()) continue;
          const nestedId = `${id}-${normalized(randomGroup.name)}`;
          if (!folders.has(nestedId)) registerNpc(`${entry.name}/${randomGroup.name}`, nestedId, assetRoot);
        }
      }
    }
  } catch {
    // Personal PNJ folders are optional. Core/class assets remain usable.
  }
}
scanNpcFolders(pnjRoot);
if (packagedPnjRoot !== pnjRoot) scanNpcFolders(packagedPnjRoot);

/** Découvre les dossiers personnels, sans écraser un PNJ scénarisé. */
export function discoverNpcAssets(assetRoot?: string): readonly NpcDefinition[] {
  scanNpcFolders(assetRoot ?? pnjRoot);
  if (assetRoot === undefined && packagedPnjRoot !== pnjRoot) scanNpcFolders(packagedPnjRoot);
  const found: NpcDefinition[] = [];
  for (const [rawId, folder] of folders) {
    if (rawId.startsWith('asset-') || rawId === 'taimanin' || npcDefinitionById(rawId)) continue;
    const slug = rawId.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) continue;
    const id = `asset-${slug}`;
    const existing = folders.get(id);
    if (existing !== undefined) continue;
    folders.set(id, folder);
    const definition = registerDiscoveredNpc(id, folder.split('/').at(-1)!.replace(/[_-]+/g, ' '));
    found.push(definition);
  }
  return found;
}

function folderFor(npcId: string) {
  return folders.get(normalized(npcId));
}

/** Scènes de repli issues des dossiers de classes quand le PNJ n'a pas d'assets personnels. */
function classFallbackActs(npcId: string): { act: string; url: string }[] {
  const fallbackClass = fallbackClassByNpcId[normalized(npcId)];
  if (fallbackClass === undefined) return [];
  const variant = preferredClassVariant(fallbackClass);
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

/** Sections d'images d'un PNJ ; le portrait de profil suit l'état de la PNJ. */
export type NpcPortraitSection = 'calm' | 'horny' | 'edging' | 'broken';

/** Première image d'une section d'un dossier de PNJ (préférence aux fichiers « 0… »). */
function personalPortrait(folder: string, section: NpcPortraitSection): string | null {
  const root = folderRoots.get(folder);
  if (!root) return null;
  let entries: Dirent[];
  try { entries = readdirSync(join(root, section), { withFileTypes: true }); } catch { return null; }
  const images = entries.filter(entry => entry.isFile() && /\.(png|webp)$/i.test(entry.name)).map(entry => entry.name).sort();
  const portrait = images.find((name) => name.startsWith('0')) ?? images[0];
  if (portrait) files.set(`${folder}/${section}/${portrait}`, join(root, section, portrait));
  return portrait
    ? `/pnj-assets/${folder.split('/').map(encodeURIComponent).join('/')}/${section}/${encodeURIComponent(portrait)}`
    : null;
}

/**
 * Portrait de profil d'un PNJ. Pour une section autre que `calm`, on prend l'image de ce
 * dossier ; en `broken`, à défaut, celle de la classe de repli ; sinon le portrait calme.
 */
export function npcPortrait(npcId: string, section: NpcPortraitSection = 'calm'): string | null {
  const id = normalized(npcId);
  const fallback = fallbackPortraits[id];
  const folder = folderFor(npcId);
  const calm = (): string | null => (folder ? personalPortrait(folder, 'calm') : null) ?? fallback ?? null;
  if (section === 'calm') return calm();
  const personal = folder ? personalPortrait(folder, section) : null;
  if (personal) return personal;
  const fallbackClass = fallbackClassByNpcId[id];
  const calmPortrait = calm();
  return section === 'broken' && fallbackClass !== undefined && calmPortrait !== null
    ? stagePortrait(fallbackClass, 'broken', calmPortrait)
    : calmPortrait;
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
  const key = `${folder}/${section}/${filename}`;
  return files.get(key) ?? files.get(key.replace(/\.png$/i, '.webp')) ?? null;
}

export function npcAssetContentType(filename: string) {
  return extname(filename).toLowerCase() === '.webp' ? 'image/webp' : 'image/png';
}
