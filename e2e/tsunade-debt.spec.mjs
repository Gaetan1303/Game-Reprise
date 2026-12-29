import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;
const dungeon = `${api}/dungeons/demo`;

async function post(request, path, data) {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

test('Tsunade est découverte en ville, le chapitre 1 se suspend et reprend dans le dialogue JRPG', async ({ request, page }) => {
  const action = (id, data = {}) => post(request, `/dungeons/demo/actions/${id}`, data);
  await startCampaign(action);

  // Place the freshly started campaign in the city for this focused UI test.
  // It does not add NPC discovery or quest flags: the server discovery sync does that.
  const saved = await (await request.get(`${dungeon}/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.activeView = 'town';
  fixture.activeTownLocationId = null;
  fixture.city.minuteOfDay = 600;
  fixture.world = {
    ...fixture.world,
    position: 'city',
    district: 'city-streets',
    service: null,
    visited: [...new Set([...(fixture.world?.visited ?? ['helliyard']), 'helliyard', 'city'])],
  };
  await post(request, '/dungeons/demo/save', { save: JSON.stringify(fixture) });
  await page.goto('/');

  const tavern = page.locator('.jrpg-service').filter({ has: page.getByRole('heading', { name: 'Taverne' }) });
  await tavern.getByRole('button', { name: /Entrer/ }).click();
  const panel = page.locator('.ntr-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.ntr-card', { hasText: 'Tsunade' })).toHaveCount(1);
  await expect(panel.locator('.ntr-card', { hasText: 'Kuroba Marraine' })).toHaveCount(0);
  const serviceNpc = page.locator('.ntr-card', { hasText: 'Tsunade' });
  await serviceNpc.getByRole('button', { name: 'Parler', exact: true }).click();

  const overlay = page.locator('.dialogue-overlay');
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Lui demander ce qui se passe' }).click();
  await expect(overlay.locator('.dialogue-quest-chapter')).toContainText('Chapitre 1');
  await expect(overlay.locator('.dialogue-text')).toContainText('série de malchance');
  await expect(overlay.getByRole('button', { name: /500 or|choisir une voie|domination/i })).toHaveCount(0);

  await overlay.getByRole('button', { name: /Observer la table/ }).click();
  await expect(overlay.locator('.dialogue-quest-clues')).toContainText('Un détail étrange à la table');
  await overlay.getByRole('button', { name: 'Fermer la conversation' }).click();
  await expect(overlay).toHaveCount(0);

  await serviceNpc.getByRole('button', { name: 'Parler', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: /Lui dire ce que tu as remarqué/ })).toBeVisible();
});
