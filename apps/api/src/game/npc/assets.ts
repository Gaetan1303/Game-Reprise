import { readdirSync, statSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';

const pnjRoot = fileURLToPath(new URL('../../../../../PNJ/', import.meta.url));
const folders = new Map<string, string>();
const files = new Map<string, string>();
const scenes = new Map<string, { tag: string; url: string }[]>();
const acts = new Map<string, { act: string; url: string }[]>();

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

let pnjEntries: Dirent[];
try { pnjEntries = readdirSync(pnjRoot, { withFileTypes: true }); } catch { pnjEntries = []; }
for (const entry of pnjEntries) {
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

function folderFor(npcId: string) {
  return folders.get(normalized(npcId));
}

export function npcPortrait(npcId: string) {
  const folder = folderFor(npcId);
  if (!folder) return null;
  let calmFiles: string[];
  try { calmFiles = readdirSync(join(pnjRoot, folder, 'calm')); } catch { return null; }
  const portrait = calmFiles.filter((name) => /^0.*\.(png|webp)$/i.test(name)).sort()[0];
  return portrait ? `/pnj-assets/${folder.split('/').map(encodeURIComponent).join('/')}/calm/${encodeURIComponent(portrait)}` : null;
}

export function npcActScenes(npcId: string) {
  return acts.get(normalized(npcId)) ?? [];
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
