import { once } from 'node:events';
import { fork } from 'node:child_process';
import { test as base, expect } from '@playwright/test';

export { expect };

// Port attendu par playwright.config.mjs : on neutralise tout PORT hérité de
// l'environnement pour que le serveur de jeu écoute toujours sur 3001.
const E2E_PORT = '3001';

async function withBuiltServer(entry, args, use) {
  const child = fork(entry, args, {
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, PORT: E2E_PORT },
  });
  const exited = once(child, 'exit');
  let timer;
  try {
    await Promise.race([
      once(child, 'message').then(([message]) => {
        if (message !== 'ready') throw new Error(`Démarrage inattendu de ${entry}.`);
      }),
      exited.then(([code]) => { throw new Error(`${entry} s’est arrêté (code ${code}).`); }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Délai de démarrage dépassé pour ${entry}.`)), 8000);
      }),
    ]);
    await use();
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
  }
}

export const test = base.extend({
  gameServer: [async ({}, use) => {
    await withBuiltServer('build/apps/api/src/server.mjs', ['--play'], use);
  }, { auto: true }],
});
