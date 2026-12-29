import { expect, test } from './fixtures.mjs';
import { startCityCampaign, enterTavern, clickDialogue, readFixture, writeFixture } from './tsunade-helpers.mjs';

test('La Tavernière : introduction, suspension et reprise sans étiquettes de routes', async ({ request, page }, testInfo) => {
  await startCityCampaign(request, page);
  await enterTavern(page);
  const card = page.locator('.ntr-card').filter({ has: page.getByRole('heading', { name: 'La Tavernière', exact: true }) });
  await card.getByRole('button', { name: 'Discuter', exact: true }).click();
  await clickDialogue(page, 'Découvrir son mariage avec Joran');
  const overlay = page.locator('.dialogue-overlay');
  await expect(overlay.getByRole('button', { name: 'Proposer à Joran de rejoindre la chevalerie' })).toBeVisible();
  await expect(overlay.getByRole('button', { name: /Voie (neutre|yandere|espionnage)|Voie de l’amour/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('taverniere-dialogue.png'), animations: 'disabled' });
  const saved = await readFixture(request);
  await writeFixture(request, saved);
  await page.reload();
  await card.getByRole('button', { name: 'Discuter', exact: true }).click();
  await expect(overlay.getByRole('button', { name: 'Proposer à Joran de rejoindre la chevalerie' })).toBeVisible();
  await expect(overlay.getByRole('button', { name: 'Découvrir son mariage avec Joran' })).toHaveCount(0);
});

test('événement urbain : fenêtre commune, choix unique et contexte conservé', async ({ request, page }, testInfo) => {
  await startCityCampaign(request, page);
  const saved = await readFixture(request);
  saved.city.pendingEvent = { id: 'ui-street-vendor', definitionId: 'npc-street-vendor', day: saved.day, minute: saved.city.minuteOfDay, status: 'pending' };
  await writeFixture(request, saved);
  await page.reload();
  const overlay = page.locator('.city-event-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('aria-modal', 'true');
  await expect(overlay.locator('.conversation-frame')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('urban-event.png'), animations: 'disabled' });
  const choice = overlay.locator('button:not(:disabled)').first();
  let submissions = 0;
  page.on('request', entry => { if (entry.url().endsWith('/actions/city-resolve-event')) submissions++; });
  await choice.evaluate(button => { button.click(); button.click(); });
  await expect(overlay).toHaveCount(0);
  expect(submissions).toBe(1);
  const result = await readFixture(request);
  expect(result.city.pendingEvent).toBeNull();
  expect(result.world.position).toBe(saved.world.position);
  expect(result.world.district).toBe(saved.world.district);
  await page.screenshot({ path: testInfo.outputPath('urban-event-result.png'), animations: 'disabled' });
});
