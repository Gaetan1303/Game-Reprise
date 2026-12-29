import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;
const dungeon = `${api}/dungeons/demo`;

async function post(request, path, data) {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

async function readMinutes(request) {
  const saved = await (await request.get(`${dungeon}/save`)).json();
  return JSON.parse(saved.save).city.minuteOfDay;
}

/** Patch la sauvegarde pour se retrouver en ville avec la Villageoise connue. */
async function setupCityVillageoise(request) {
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
  await post(request, '/dungeons/demo/save', { save: JSON.stringify(fixture) });
}

async function openVillageoise(page) {
  const contacts = page.locator('.ntr-panel');
  await expect(contacts).toBeVisible();
  const npcCard = contacts.locator('.ntr-card', { hasText: 'Villageoise' }).first();
  await npcCard.getByRole('button', { name: 'Discuter', exact: true }).click();
  const overlay = page.locator('.dialogue-overlay');
  await expect(overlay).toBeVisible();
  return overlay;
}

/**
 * Intercepte les POST dialogue-action : la première requête atteint le serveur
 * (validation + exécution) mais sa réponse est perdue ; les rejeus sont perdus
 * aussi, ce qui force le client à relire l'état autoritaire du jeu.
 */
async function loseDialogueResponses(page) {
  let seen = 0;
  await page.route('**/actions/dialogue-action', async (route) => {
    seen += 1;
    if (seen === 1) await route.fetch();
    await route.abort();
  });
  return () => seen;
}

test('réponse perdue après validation serveur : action sociale reprise sans double coût', async ({ request, page }) => {
  const action = (id, data = {}) => post(request, `/dungeons/demo/actions/${id}`, data);
  await startCampaign(action);
  await setupCityVillageoise(request);
  await page.goto('/');
  const overlay = await openVillageoise(page);

  const minutesBefore = await readMinutes(request);
  const seen = await loseDialogueResponses(page);
  const textBefore = await overlay.locator('.dialogue-text').textContent();

  await overlay.getByRole('button', { name: /Saluer/ }).click();

  // La réponse est perdue puis le rejeu aussi : le client relit l'état
  // autoritaire et remonte la session avec sa révision courante.
  await expect.poll(seen).toBeGreaterThan(0);
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('.dialogue-error')).toHaveCount(0);
  await expect.poll(async () => overlay.locator('.dialogue-text').textContent()).not.toBe(textBefore);

  // Coût payé une seule fois (Saluer = 5 min), aucune interface bloquée.
  expect(await readMinutes(request)).toBe(minutesBefore + 5);
  const session = await (await request.get(`${dungeon}/dialogue`)).json();
  expect(session.dialogue).not.toBeNull();
  expect(session.dialogue.status).toBe('ACTIVE');
});

test('réponse perdue après validation serveur : l’attaque bascule en combat et retire l’overlay', async ({ request, page }) => {
  const action = (id, data = {}) => post(request, `/dungeons/demo/actions/${id}`, data);
  await startCampaign(action);
  await setupCityVillageoise(request);
  await page.goto('/');
  const overlay = await openVillageoise(page);

  const seen = await loseDialogueResponses(page);
  const attack = overlay.getByRole('button', { name: 'Attaquer', exact: true });
  await expect(attack).toBeVisible();
  await attack.click();

  // Le combat a démarré côté serveur ; le client relit l’état autoritaire,
  // retire l’overlay et affiche le combat.
  await expect.poll(seen).toBeGreaterThan(0);
  await expect(overlay).toHaveCount(0);
  const state = await (await request.get(dungeon)).json();
  expect(state.view).toBe('urban-combat');
  expect(state.urbanBattle).not.toBeNull();
  await expect(page.locator('text=/affrontent|affronte/')).toBeVisible();
});
