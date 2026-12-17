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

/** Start a real campaign through the skippable learning path. */
export async function startCampaign(action) {
  let state = (await action('begin-onboarding')).dungeon;
  const advance = async () => { state = (await action('narrative-continue', { stepId: state.narrative.stepId, revision: state.narrative.revision })).dungeon; };
  const choose = async choice => { state = (await action('narrative-choice', { stepId: state.narrative.stepId, revision: state.narrative.revision, choice })).dungeon; };
  while (state.narrative.stepId !== 'Q01') await advance();
  await choose('proceed'); await advance(); await choose('skip');
  await advance(); await advance(); await choose('answer2'); await advance();
  state = (await action('commit-character', { name: 'Aiden' })).dungeon;
  state = (await action('commit-origin', { originId: 'blood', allocation: { strength:0,magic:0,espionage:0,craft:0,diplomacy:0,command:0 } })).dungeon;
  await advance(); await advance();
  state = (await action('commit-awakening', { signatureId: 'blood.vital-trace' })).dungeon;
  state = (await action('set-difficulty', { difficulty: 'normal' })).dungeon;
  await advance(); await choose('confirm'); await advance(); await advance();
  expect(state.onboardingStage).toBe('day-one');
}
