import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;
const dungeon = `${api}/dungeons/demo`;

test('dialogue Visual Novel : Parler ouvre la session, Saluer fait évoluer la conversation sans rechargement', async ({ request, page }, testInfo) => {
  expect((await request.get(`${api}/health`)).ok()).toBe(true);
  const post = async (path, data) => {
    const response = await request.post(`${api}${path}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const action = (id, data = {}) => post(`/dungeons/demo/actions/${id}`, data);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await startCampaign(action);

  // La Villageoise est rencontrée en ville : la sauvegarde est patchée côté API
  // (le serveur reste autoritaire, la validation de sauvegarde s'applique).
  const saved = await (await request.get(`${dungeon}/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.activeView = 'town';
  fixture.world = {
    ...fixture.world,
    position: 'city',
    district: 'city-streets',
    visited: [...new Set([...(fixture.world?.visited ?? ['helliyard']), 'helliyard', 'city'])],
    knownNpcs: { ...(fixture.world?.knownNpcs ?? {}), villageoise: 'city-streets' },
  };
  fixture.npcs = { ...(fixture.npcs ?? {}), metIds: [...new Set([...(fixture.npcs?.metIds ?? []), 'villageoise'])] };
  await post('/dungeons/demo/save', { save: JSON.stringify(fixture) });

  await page.goto('/');
  await page.evaluate(() => { window.__dialogueMarker = 'session-persistante'; });

  const contacts = page.locator('.ntr-panel');
  await expect(contacts).toBeVisible();
  const npcCard = contacts.locator('.ntr-card', { hasText: 'Villageoise' }).first();
  await expect(npcCard.getByRole('button', { name: /Infiltration|Geass|Aguicher|Jouet/ })).toHaveCount(0);
  await expect(npcCard.locator('.ntr-act-heading')).toHaveCount(0);
  const talk = npcCard.getByRole('button', { name: 'Discuter', exact: true });
  await expect(talk).toBeVisible();
  await expect(npcCard.locator('.ntr-actions button')).toHaveText(['Attaquer', 'Discuter', 'Hypnotiser']);
  await npcCard.screenshot({ path: testInfo.outputPath('npc-card.png') });
  await talk.click();

  const overlay = page.locator('.dialogue-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('.dialogue-place')).toContainText('city-streets');
  await expect(overlay.locator('.dialogue-text')).not.toBeEmpty();
  const textBox = await overlay.locator('.dialogue-main').boundingBox();
  const npcBox = await overlay.locator('.dialogue-side-npc .portrait').boundingBox();
  const heroBox = await overlay.locator('.dialogue-side-hero .portrait').boundingBox();
  expect(textBox.x + textBox.width).toBeLessThanOrEqual(npcBox.x + 1);
  expect(npcBox.width).toBeGreaterThan(heroBox.width);

  const textBefore = await overlay.locator('.dialogue-text').textContent();
  let requests = 0;
  page.on('request', request => { if (request.url().endsWith('/actions/dialogue-action')) requests++; });
  const greet = overlay.getByRole('button', { name: /Saluer/ });
  await greet.focus();
  await expect(greet).toBeFocused();
  await greet.evaluate(button => { button.click(); button.click(); });
  await expect(overlay.locator('.dialogue-text')).not.toHaveText(textBefore);
  await overlay.locator('.dialogue-action-group summary', { hasText: 'Relations' }).click();
  await expect(overlay.getByRole('button', { name: /S'excuser|S’excuser/ })).toBeDisabled();
  for (const button of await overlay.getByRole('button', { name: /LUST/ }).all()) await expect(button).toBeDisabled();

  await overlay.locator('.dialogue-action-group summary', { hasText: 'Relations' }).click();
  expect(requests).toBe(1);
  await page.keyboard.press('Tab');
  expect(await overlay.evaluate(element => element.contains(document.activeElement))).toBe(true);
  // Aucun rechargement de page : le marqueur posé avant l'ouverture survit.
  await expect.poll(() => page.evaluate(() => window.__dialogueMarker)).toBe('session-persistante');
  for (const [width, height] of [[1280,720],[1366,768],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const end = overlay.getByRole('button', { name: 'Terminer la conversation' });
    await end.scrollIntoViewIfNeeded();
    await expect(end).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('dialogue-' + width + '.png') });
  }

  await overlay.getByRole('button', { name: 'Terminer la conversation' }).click();
  await expect(overlay).toHaveCount(0);
  await expect(contacts).toBeVisible();
  expect(errors).toEqual([]);
});
