import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

const fromSource = existsSync(new URL('./gameState.ts', import.meta.url));

if (fromSource && process.argv.includes('--play')) {
  const root = new URL('../../../', import.meta.url);
  const cwd = fileURLToPath(root);
  const run = command => execSync(command, { cwd, stdio: 'inherit' });

  if (!existsSync(new URL('node_modules/typescript/package.json', root))) {
    run('pnpm install --frozen-lockfile');
  }
  run('pnpm run build');
  if (!existsSync(new URL('build/apps/api/node_modules/sharp/package.json', root))) {
    run('pnpm --dir build install --prod --frozen-lockfile');
  }
  // The built entry starts the server itself (playMode is read from argv).
  await import(new URL('build/apps/api/src/server.mjs', root).href);
} else {
  const { startHttpServer } = await import('./http-server.mjs');
  startHttpServer({ playMode: process.argv.includes('--play') });
}
