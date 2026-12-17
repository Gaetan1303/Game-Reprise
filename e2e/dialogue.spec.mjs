import { expect, test, startCampaign } from './fixtures.mjs';

const api = 'http://127.0.0.1:3001';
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
  const talk = contacts.locator('.ntr-card', { hasText: 'Villageoise' }).first().getByRole('button', { name: 'Parler', exact: true });
  await expect(talk).toBeVisible();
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
  await overlay.getByRole('button', { name: /Saluer/ }).click();
  await expect(overlay.locator('.dialogue-text')).not.toHaveText(textBefore);
  await expect(overlay.getByRole('button', { name: /S'excuser|S’excuser/ })).toBeDisabled();

  // Aucun rechargement de page : le marqueur posé avant l'ouverture survit.
  await expect.poll(() => page.evaluate(() => window.__dialogueMarker)).toBe('session-persistante');
  await page.screenshot({ path: testInfo.outputPath('dialogue-vn.png') });

  await overlay.getByRole('button', { name: 'Terminer la conversation' }).click();
  await expect(overlay).toHaveCount(0);
  await expect(contacts).toBeVisible();
  expect(errors).toEqual([]);
});
