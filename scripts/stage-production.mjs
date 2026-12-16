import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const build = join(root, 'build');
const tracked = execFileSync('git', ['ls-files', '-z', '--', 'images', 'gifs', 'data', 'PNJ', 'slaves',
  ':(glob)**/package.json'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const files = [...new Set([...tracked, 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'apps/web/index.html', 'scripts/serve-web.mjs'])];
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
const missing = [];
for (let offset = 0; offset < files.length; offset += 24) {
  await Promise.all(files.slice(offset, offset + 24).map(async file => {
    try {
      await stage(file);
    } catch (error) {
      if (error.code !== 'ENOENT' || !/^(?:images|gifs|data|PNJ|slaves)\//.test(file)) throw error;
      missing.push(file);
    }
  }));
}
if (missing.length) {
  console.warn(`${missing.length} ressources suivies absentes du dossier de travail.`);
  if (process.env.CI) process.exitCode = 1;
}
