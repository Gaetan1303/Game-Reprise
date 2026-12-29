import { existsSync, readdirSync, statSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, extname, join } from 'node:path';
import type { Dirent, FSWatcher } from 'node:fs';
import { classImageRoot, classImageVariants, preferredClassVariant } from '../assets/classes.js';
import { actForImageTag } from '../assets/actTags.js';
import { stagePortrait } from '../raid/images.js';
import { canonicalNpcId, npcDefinitionById, registerDiscoveredNpc } from '../../../../../packages/content/src/npcs.js';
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
const portraits = new Map<string, string>();
const nestedSections = new Map<string, string[]>();
const classActs = new Map<string, { act: string; url: string }[]>();
const folderScanStamps = new Map<string, string>();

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
  liane: 'priestess',
  anselme: 'priestess',
  aldous: 'priestess',
  sylas: 'priestess',
  receptionist: 'priestess',
  taverniere: 'dancer',
  tsunade: 'alchemist',
  villageoise: 'hunter',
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

function normalized(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tagTokens(filename: string) {
  return normalized(filename.replace(/\.[^.]+$/, '').replace(/\d+/g, ' '))
    .split(/[^a-z]+/).filter((token) => token.length > 1);
}

function registerNpc(folder: string, npcId = folder === 'Pretresse' ? 'pretresse' : normalized(folder), assetRoot = pnjRoot) {
  npcId = canonicalNpcId(npcId);
  const root = join(assetRoot, folder);
  const sections = ['calm', 'horny', 'edging', 'broken', 'acts'];
  const stamp = () => [...sections, ...(nestedSections.get(root) ?? [])].map(section => {
    try {
      const info = statSync(join(root, section), { bigint: true });
      return info.mtimeNs + ':' + info.ctimeNs + ':' + info.size;
    } catch { return '-'; }
  }).join('|');
  if (folderRoots.get(folder) === root && folderScanStamps.get(root) === stamp()) return;
  const nestedPaths: string[] = [];
  nestedSections.set(root, nestedPaths);
  for (const section of sections) portraits.delete(folder + '/' + section);
  folders.set(npcId, folder);
  folderRoots.set(folder, root);
  acts.set(npcId, []);
  scenes.set(npcId, []);
  for (const key of files.keys()) if (key.startsWith(`${folder}/`)) files.delete(key);
  for (const section of sections) {
    const sectionPath = join(root, section);
    let entries: string[];
    try { entries = readdirSync(sectionPath).sort(); } catch { continue; }
    const candidates = entries.map(filename => ({ filename, directoryTag: '' }));
    if (section === 'acts') {
      for (const tag of entries) {
        if (!/^[\w-]+$/.test(tag)) continue;
        let nested: Dirent[];
        try { nested = readdirSync(join(sectionPath, tag), { withFileTypes: true }); } catch { continue; }
        nestedPaths.push(join(section, tag));
        for (const entry of nested.sort((a, b) => a.name.localeCompare(b.name))) {
          if (!entry.isFile() || /^(?:thumb|profile)/i.test(entry.name)) continue;
          candidates.push({ filename: `${tag}/${entry.name}`, directoryTag: tag });
        }
      }
    }
    for (const { filename, directoryTag } of candidates) {
      if (!/\.(png|webp)$/i.test(filename)) continue;
      const absolute = join(sectionPath, filename);
      try { if (!statSync(absolute).isFile()) continue; } catch { continue; }
      const encodedFolder = folder.split('/').map(encodeURIComponent).join('/');
      const url = `/pnj-assets/${encodedFolder}/${section}/${encodeURIComponent(filename)}`;
      files.set(`${folder}/${section}/${filename}`, absolute);
      if (section !== 'acts') {
        const key = folder + '/' + section;
        const previous = portraits.get(key);
        if (!previous || (filename.startsWith('0') && !previous.includes('/' + section + '/0'))) portraits.set(key, url);
        continue;
      }

      const tokens = tagTokens(filename);
      const filtered = [...new Set([...(directoryTag ? [normalized(directoryTag)] : []),
        ...tokens.filter((token) => !['scene', 'profile', 'image'].includes(token))])];
      for (const token of filtered) {
        const bucket = scenes.get(npcId) ?? [];
        bucket.push({ tag: token, url });
        const canonical = actForImageTag(token);
        if (canonical !== undefined && canonical !== token) bucket.push({ tag: canonical, url });
        scenes.set(npcId, bucket);
      }
      const act = filtered.map(actForImageTag).find((tag) => tag !== undefined);
      if (act !== undefined) {
        const bucket = acts.get(npcId) ?? [];
        if (!bucket.some((item) => item.act === act)) bucket.push({ act, url });
        acts.set(npcId, bucket);
      }
    }
  }
  folderScanStamps.set(root, stamp());
}

function scanNpcFolders(assetRoot: string): void {
  try {
    for (const entry of readdirSync(assetRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue;
      const id = normalized(entry.name);
      const currentFolder = folders.get(id);
      if (currentFolder === undefined || folderRoots.get(currentFolder) === join(assetRoot, entry.name)) {
        registerNpc(entry.name, id, assetRoot);
      }
      if (entry.name.toLowerCase() === 'taimanin') {
        for (const randomGroup of readdirSync(join(assetRoot, entry.name), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!randomGroup.isDirectory()) continue;
          const nestedId = `${id}-${normalized(randomGroup.name)}`;
          const nestedFolder = `${entry.name}/${randomGroup.name}`;
          const currentNestedFolder = folders.get(nestedId);
          if (currentNestedFolder === undefined || folderRoots.get(currentNestedFolder) === join(assetRoot, nestedFolder)) {
            registerNpc(nestedFolder, nestedId, assetRoot);
          }
        }
      }
    }
  } catch {
    // Personal PNJ folders are optional. Core/class assets remain usable.
  }
}
let dirty = true;

/** Seul le serveur vivant surveille les ajouts. Les lectures DTO restent en mémoire. */
export function watchNpcAssets() {
  const watchers: FSWatcher[] = [];
  for (const root of new Set([pnjRoot, packagedPnjRoot])) {
    if (!existsSync(root)) continue;
    try {
      const watcher = watch(root, { persistent: false, recursive: true }, (_, filename) => {
        dirty = true;
        if (!filename) { folderScanStamps.clear(); return; }
        const parts = filename.replaceAll('\\', '/').split('/');
        const depth = parts[0]?.toLowerCase() === 'taimanin' ? 2 : 1;
        folderScanStamps.delete(join(root, ...parts.slice(0, depth)));
      });
      watcher.on('error', () => { dirty = true; watcher.close(); });
      watchers.push(watcher);
    } catch { /* La découverte explicite reste disponible sans surveillance native. */ }
  }
  return () => { for (const watcher of watchers) watcher.close(); };
}

export function npcAssetsChanged() { return dirty; }

/** Découvre les dossiers personnels, sans écraser un PNJ scénarisé. */
export function discoverNpcAssets(assetRoot?: string): readonly NpcDefinition[] {
  if (assetRoot === undefined) {
    if (!dirty) return [];
    dirty = false;
  }
  scanNpcFolders(assetRoot ?? pnjRoot);
  if (assetRoot === undefined && packagedPnjRoot !== pnjRoot) scanNpcFolders(packagedPnjRoot);
  const found: NpcDefinition[] = [];
  for (const [rawId, folder] of folders) {
    if (rawId.startsWith('asset-') || rawId === 'taimanin' || npcDefinitionById(rawId)) continue;
    const slug = rawId.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) continue;
    const id = `asset-${slug}`;
    const existing = folders.get(id);
    // Le PNJ découvert garde l'index construit sous le nom du dossier, y compris
    // quand de nouvelles images sont ajoutées pendant une partie en cours.
    acts.set(id, acts.get(rawId) ?? []);
    scenes.set(id, scenes.get(rawId) ?? []);
    if (existing !== undefined) continue;
    folders.set(id, folder);
    const definition = registerDiscoveredNpc(id, folder.split('/').at(-1)!.replace(/[_-]+/g, ' '));
    found.push(definition);
  }
  return found;
}

discoverNpcAssets();

function folderFor(npcId: string) {
  return folders.get(normalized(npcId));
}

/** Scènes de repli issues des dossiers de classes quand le PNJ n'a pas d'assets personnels. */
function classFallbackActs(npcId: string): { act: string; url: string }[] {
  const fallbackClass = fallbackClassByNpcId[normalized(npcId)];
  if (fallbackClass === undefined) return [];
  const cached = classActs.get(fallbackClass);
  if (cached) return cached;
  const result: { act: string; url: string }[] = [];
  const variants = classImageVariants(fallbackClass);
  for (const variant of new Set([preferredClassVariant(fallbackClass), ...variants])) {
    const actsRoot = join(classImageRoot, fallbackClass, variant, 'acts');
    let entries: Dirent[];
    try { entries = readdirSync(actsRoot, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name)); } catch { continue; }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const act = actForImageTag(entry.name);
      if (act === undefined || result.some(item => item.act === act)) continue;
      let sceneFiles: string[];
      try {
        sceneFiles = readdirSync(join(actsRoot, entry.name))
          .filter((name) => /^scene.*\.(png|webp)$/i.test(name))
          .sort()
          .slice(0, 1);
      } catch { continue; }
      for (const filename of sceneFiles) {
        result.push({ act, url: `/images/classes/${fallbackClass}/${encodeURIComponent(variant)}/acts/${encodeURIComponent(entry.name)}/${encodeURIComponent(filename)}` });
      }
    }
  }
  classActs.set(fallbackClass, result);
  return result;
}

for (const id of Object.keys(fallbackClassByNpcId)) classFallbackActs(id);

/** Sections d'images d'un PNJ ; le portrait de profil suit l'état de la PNJ. */
export type NpcPortraitSection = 'calm' | 'horny' | 'edging' | 'broken';

/** Première image d'une section d'un dossier de PNJ (préférence aux fichiers « 0… »). */
function personalPortrait(folder: string, section: NpcPortraitSection): string | null {
  return portraits.get(folder + '/' + section) ?? null;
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
  const merged = new Map<string, { act: string; url: string }>();
  // The civilian priestess and the raider priestess share a class but not a
  // scene target. Keep the class fallback for other NPCs with no personal pack.
  const classScenes = id === 'pretresse' ? [] : classFallbackActs(id);
  for (const scene of [...(acts.get(id) ?? []), ...classScenes, ...(fallbackActs[id] ?? [])]) {
    if (!merged.has(scene.act)) merged.set(scene.act, scene);
  }
  return [...merged.values()];
}

/** Un acte validé montre d'abord son image taguée, puis le portrait du PNJ. */
export function npcActImage(npcId: string, act: string): string {
  return npcActScenes(npcId).find(scene => scene.act === act)?.url ??
    npcPortrait(npcId, 'horny') ?? npcActScenes(npcId)[0]?.url ?? '/images/icons/lust_icon.webp';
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

/** Scènes personnelles du PNJ, y compris les tags propres à son pack. */
export function npcSceneCatalog(npcId: string) {
  const found = new Map<string, string>();
  for (const { tag, url } of scenes.get(normalized(npcId)) ?? []) {
    if (!found.has(tag)) found.set(tag, url);
  }
  return [...found].map(([tag, image]) => ({ tag, image }));
}

export function readNpcAsset(folder: string, section: string, filename: string) {
  if (!['calm', 'horny', 'edging', 'broken', 'acts'].includes(section)) return null;
  const key = `${folder}/${section}/${filename}`;
  return files.get(key) ?? files.get(key.replace(/\.png$/i, '.webp')) ?? null;
}

export function npcAssetContentType(filename: string) {
  return extname(filename).toLowerCase() === '.webp' ? 'image/webp' : 'image/png';
}
