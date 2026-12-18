import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, startCampaign } from './fixtures.mjs';

const api = 'http://127.0.0.1:3001';

test('arsenal tactique : choix, tour du piège, intervention et résultat', async ({ page, request }) => {
  test.setTimeout(120_000);
  const action = async (id, data = {}) => {
    const response = await request.post(`${api}/dungeons/demo/actions/${id}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  await startCampaign(action);
  await action('end-day');
  let state;
  for (let step = 0; step < 30; step += 1) {
    state = await (await request.get(`${api}/dungeons/demo`)).json();
    if (state.raid?.trapEncounter !== null && state.raid?.trapEncounter !== undefined) break;
    if (state.narrative) await action('narrative-continue', { stepId: state.narrative.stepId, revision: state.narrative.revision });
    else if (state.raid?.blockedReason !== null) await action('continue-raid');
    else await action('advance-raid');
  }
  expect(state?.raid?.trapPhase).toBe('selection');
  await page.goto(pathToFileURL(resolve('build/apps/web/index.html')).href);
  await page.getByRole('link', { name: 'ouvrez le jeu' }).click();
  const arena = page.locator('.trap-tactical-screen');
  await expect(arena).toBeVisible();
  await expect(arena.locator('.trap-tactical-heading h2')).toHaveText('Choix du piège');
  await arena.locator('button[data-action-id="trigger-trap"]:enabled').first().click();
  await expect(arena.locator('.trap-tactical-heading h2')).toHaveText('Tour du piège');
  await arena.locator('button[data-action-id="continue-trap"]').click();
  await expect(arena.locator('.trap-tactical-heading h2')).toContainText('Intervention de');
  await arena.locator('button[data-action-id="end-battle-turn"]').click();
  await expect(arena.locator('.trap-tactical-heading h2')).toHaveText('Résultat');
  await expect(arena.locator('.trap-result-art')).toHaveAttribute('src', /\/images\//);
});
