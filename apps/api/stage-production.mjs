import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createConnection } from 'node:net';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

const root = fileURLToPath(new URL('../../', import.meta.url));
const subfolder = process.argv[2];
if (subfolder !== undefined && !/^[\w-]+$/.test(subfolder)) throw new Error('Dossier de build invalide.');
const build = join(root, 'build', subfolder ?? '');
const tracked = execFileSync('git', ['ls-files', '-z', '--', 'images', 'gifs', 'data',
  ':(glob)**/package.json'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
// Les assets PNJ font partie du jeu et sont ignorés par Git. Ils sont copiés
// depuis le dépôt de travail s'il existe ; sans eux (CI, extraction neuve), la
// distribution est composée sans illustrations PNJ plutôt que d'échouer.
const pnjFiles = existsSync(join(root, 'PNJ'))
  ? await readdir(join(root, 'PNJ'), { recursive: true, withFileTypes: true })
  : [];
const pnjPaths = pnjFiles.filter(entry => entry.isFile())
  .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
const imageRoots = ['images'];
async function listImages(directory, extension) {
  try {
    const files = await readdir(directory, { recursive: true, withFileTypes: true });
    return files.filter(file => file.isFile() && extension.test(file.name))
      .map(file => join(file.parentPath, file.name));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return [];
  }
}

const mediaFiles = (await Promise.all(imageRoots.map(directory =>
  listImages(join(root, directory), /\.webp$/i)))).flat();
const optimized = new Set(mediaFiles.map(file => relative(root, file).replaceAll('\\', '/')));
const files = [...new Set([
  ...tracked.filter(file => {
    if (!/\.png$/i.test(file)) return true;
    const webp = file.replace(/\.png$/i, '.webp');
    return !optimized.has(webp) && !optimized.has(webp.replace(/_00001_\.webp$/i, '.webp'));
  }),
  ...optimized, ...pnjPaths, 'README.md', 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'apps/web/index.html', 'apps/web/serve.mjs',
])];
const directories = new Map();

async function stage(file) {
  const target = join(build, file);
  const directory = dirname(target);
  if (!directories.has(directory)) directories.set(directory, mkdir(directory, { recursive: true }));
  await directories.get(directory);
  return copyFile(join(root, file), target);
}

await cp(join(root, 'apps/web/src'), join(build, 'apps/web/src'), {
  recursive: true,
  filter: file => !basename(file).endsWith('.test.js'),
});
await copyFile(join(root, 'apps/api/Jouer.cmd'), join(build, 'Jouer.cmd'));
const missing = [];
for (let offset = 0; offset < files.length; offset += 24) {
  await Promise.all(files.slice(offset, offset + 24).map(async file => {
    try {
      await stage(file);
    } catch (error) {
      if (error.code !== 'ENOENT' || !/^(?:images|gifs|data)\//.test(file)) throw error;
      missing.push(file);
    }
  }));
}
const packaged = new Set(files);
const stagedPngs = (await Promise.all(imageRoots.map(directory =>
  listImages(join(build, directory), /\.png$/i)))).flat();
const stale = stagedPngs.filter(file => !packaged.has(relative(build, file).replaceAll('\\', '/')));

function gamePortInUse() {
  return new Promise(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port: 3001 });
    socket.setTimeout(500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(true); });
    socket.once('error', error => resolve(error.code !== 'ECONNREFUSED'));
  });
}

if (stale.length && !(await gamePortInUse())) {
  for (const file of stale) await unlink(file);
}

if (missing.length) {
  globalThis.console.warn(`${missing.length} ressources suivies absentes du dossier de travail.`);
  if (process.env.CI) process.exitCode = 1;
}

// Rend la distribution exécutable telle quelle : dépendances de production
// installées une seule fois, au plus près du dossier staging, en layout plat
// (hoisted) pour survivre à la déréférenciation des symlinks par zip.
const sharpMarker = join(build, 'node_modules/sharp/package.json');
if (!existsSync(sharpMarker)) {
  execFileSync('pnpm', ['--dir', build, 'install', '--prod', '--frozen-lockfile', '--config.node-linker=hoisted'], {
    stdio: 'inherit', cwd: root, shell: process.platform === 'win32',
  });
}

// Manifeste des assets autorisés : liste exhaustive de la distribution avec
// empreinte SHA-256, après installation des dépendances (node_modules exclu).
const FORBIDDEN = [
  [/^slaves\//, 'ressources personnelles slaves'],
  [/^apps\/api\/data\/portraits\//, 'portraits téléversés du joueur'],
  [/(^|\/)\.env($|\.)/, 'secrets'],
  [/\.(?:save|bak|sqlite3?|db)$/i, 'sauvegardes ou bases locales'],
];
function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}
const manifest = {};
for (const dir of [build, join(build, 'apps'), join(build, 'packages'), join(build, 'src')]) {
  if (!existsSync(dir)) continue;
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name === 'manifest.json') continue;
    if (entry.parentPath.split(/[\\/]/).includes('node_modules')) continue;
    const path = relative(build, join(entry.parentPath, entry.name)).replaceAll('\\', '/');
    manifest[path] = await sha256(join(build, path));
  }
}
const leaked = Object.keys(manifest).flatMap((path) => FORBIDDEN
  .filter(([pattern]) => pattern.test(path)).map(([, label]) => `${path} (${label})`));
if (leaked.length) throw new Error(`La distribution contient des fichiers interdits :\n${leaked.join('\n')}`);
await writeFile(join(build, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
globalThis.console.log(`Manifeste : ${Object.keys(manifest).length} fichiers empreints (SHA-256).`);
