import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;
const dungeon = api + '/dungeons/demo';

test('Correction dans le menu LUST applique les dégâts et affiche le statut sans animation', async ({ page, request }) => {
  test.setTimeout(120_000);
  async function post(path, data) {
    const response = await request.post(api + path, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  const action = (id, data = {}) => post('/dungeons/demo/actions/' + id, data);
  const read = async () => (await request.get(dungeon)).json();
  await startCampaign(action);
  const fixture = JSON.parse((await (await request.get(dungeon + '/save')).json()).save);
  fixture.player.level = 10;
  fixture.player.skillPoints = 10;
  fixture.player.sin.taint.wrath = 45;
  await post('/dungeons/demo/save', { save: JSON.stringify(fixture) });
  await action('sin-learn', { id: 'wrath.trunk.heavy-hand' });
  await action('sin-learn', { id: 'wrath.correct.correction' });
  await action('end-day');
  for (let step = 0; step < 30; step += 1) {
    const state = await read();
    if (state.raid?.trapPhase === 'selection') break;
    if (state.narrative) await action('narrative-continue', { stepId: state.narrative.stepId, revision: state.narrative.revision });
    else if (state.raid?.blockedReason !== null) await action('continue-raid');
    else await action('advance-raid');
  }
  expect((await read()).raid.trapPhase).toBe('selection');
  await page.goto('/');
  const arena = page.locator('.trap-tactical-screen');
  await expect(arena).toBeVisible();
  await arena.locator('button[data-action-id="trigger-trap"]:enabled').first().click();
  await expect(arena.locator('.trap-tactical-heading h2')).toHaveText('Tour du piège');
  await arena.locator('button[data-action-id="continue-trap"]').click();
  await expect(arena.locator('.trap-tactical-heading h2')).toContainText('Intervention de');
  const before = await read();
  await arena.getByRole('button', { name: 'LUST', exact: true }).click();
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/actions/sin-lust-act') && response.request().method() === 'POST');
  await page.getByRole('dialog', { name: 'LUST' }).getByRole('button', { name: /Correction/ }).click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  const result = await response.json();
  expect(result.combatResult.damage).toBeGreaterThan(0);
  expect(result.combatResult.lustGained).toBe(0);
  await expect.poll(async () => (await read()).raid.raiderHp).toBe(before.raid.raiderHp - result.combatResult.damage);
  await expect(arena.locator('.raid-events .command-feedback').filter({ hasText: /Correction/ }).first()).toContainText('PV');
  await expect(page.locator('.toast-message').filter({ hasText: /Correction/ })).toHaveCount(0);
  await expect(arena.locator('.raid-status').filter({ hasText: 'wrath-correction' })).toContainText('2 tours');
  await expect(page.locator('.action-scene')).toHaveCount(0);
});
