import { expect, startCampaign, E2E_API } from './fixtures.mjs';

export const api = E2E_API;
export const dungeon = `${api}/dungeons/demo`;

export async function post(request, path, data) {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

export async function action(request, id, data = {}) {
  return post(request, `/dungeons/demo/actions/${id}`, data);
}

export async function readFixture(request) {
  const response = await request.get(`${dungeon}/save`);
  expect(response.ok(), await response.text()).toBe(true);
  const saved = await response.json();
  return JSON.parse(saved.save);
}

export async function writeFixture(request, fixture) {
  await post(request, '/dungeons/demo/save', { save: JSON.stringify(fixture) });
}

export async function startCityCampaign(request, page) {
  await startCampaign((id, data) => action(request, id, data));
  const fixture = await readFixture(request);
  fixture.activeView = 'town';
  fixture.activeTownLocationId = null;
  fixture.city.minuteOfDay = 600;
  fixture.city.pendingEvent = null;
  fixture.world = {
    ...fixture.world,
    position: 'city',
    district: 'city-streets',
    service: null,
    travel: null,
    visited: [...new Set([...(fixture.world?.visited ?? ['helliyard']), 'helliyard', 'city'])],
  };
  fixture.dialogue = null;
  fixture.dialogueQueue = [];
  fixture.urbanBattle = null;
  await writeFixture(request, fixture);
  await page.goto('/');
  await expect(page.locator('.jrpg-service').first()).toBeVisible();
}

export async function enterTavern(page) {
  if (await page.locator('.jrpg-town-location').count() > 0) return;
  const tavern = page.locator('.jrpg-service').filter({ has: page.getByRole('heading', { name: 'Taverne' }) });
  await tavern.getByRole('button', { name: /Entrer/ }).click();
  await expect(page.locator('.jrpg-town-location')).toBeVisible();
}

export async function openTsunade(page) {
  if (await page.locator('.dialogue-overlay').count() > 0) return;
  await enterTavern(page);
  const card = page.locator('.ntr-card').filter({ hasText: 'Tsunade' });
  await card.getByRole('button', { name: 'Discuter', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
}

export async function openMarraine(page) {
  if (await page.locator('.dialogue-overlay').count() > 0) return;
  const card = page.locator('.ntr-card').filter({ hasText: 'Kuroba Marraine' });
  await card.getByRole('button', { name: 'Discuter', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
}

export async function clickDialogue(page, label) {
  const overlay = page.locator('.dialogue-overlay');
  const button = overlay.getByRole('button', { name: label });
  await expect(button).toBeVisible();
  if (label === 'Lui demander ce qui se passe' || label === 'Affronter Kuroba dans le combat urbain') await page.screenshot({ path: 'test-results/dialogue-scenes/' + (label.startsWith('Lui') ? 'tsunade-introduction' : 'tsunade-confrontation') + '.png', animations: 'disabled' });
  const response = page.waitForResponse(item => item.url().includes('/actions/dialogue-action') && item.request().method() === 'POST');
  await button.click();
  const result = await response;
  expect(result.ok(), await result.text()).toBe(true);
}

export async function closeDialogue(page) {
  const overlay = page.locator('.dialogue-overlay');
  if (await overlay.count() === 0) return;
  await overlay.getByRole('button', { name: 'Fermer la conversation' }).click();
  await expect(overlay).toHaveCount(0);
}

export async function waitQuestNode(request, nodeId) {
  await expect.poll(async () => (await readFixture(request)).tsunadeDebt?.nodeId).toBe(nodeId);
}

export async function saveBrowser(page) {
  const settings = page.locator('#settings-dialog');
  if (!await settings.evaluate(element => element.open)) {
    const save = page.locator('.dialogue-overlay .dialogue-save');
    if (await save.isVisible()) await save.click();
    else await page.locator('#settings-button').click();
  }
  await settings.getByRole('button', { name: 'Sauvegarder dans ce navigateur' }).click();
  await expect(settings.locator('.save-load-status')).toContainText('Partie sauvegardée dans ce navigateur.');
  await page.locator('#close-settings-dialog').click();
}

export async function loadBrowser(page) {
  const settings = page.locator('#settings-dialog');
  if (!await settings.evaluate(element => element.open)) {
    const save = page.locator('.dialogue-overlay .dialogue-save');
    if (await save.isVisible()) await save.click();
    else await page.locator('#settings-button').click();
  }
  await settings.getByRole('button', { name: 'Charger depuis ce navigateur' }).click();
  await expect(settings.locator('.save-load-status')).toContainText('Partie chargée depuis ce navigateur.');
  await page.locator('#close-settings-dialog').click();
}

export async function goToStreets(page, request) {
  await closeDialogue(page);
  if (await page.locator('.jrpg-town-location').count() > 0) {
    await page.getByRole('button', { name: 'Revenir au quartier', exact: true }).click();
    await expect(page.locator('.jrpg-service').first()).toBeVisible();
  }
  const response = page.waitForResponse(item => item.url().includes('/actions/city-explore') && item.request().method() === 'POST');
  await page.getByRole('button', { name: /Rues basses/ }).click();
  const result = await response;
  expect(result.ok(), await result.text()).toBe(true);
  const fixture = await readFixture(request);
  if (fixture.city.pendingEvent !== null) {
    const overlay = page.locator('.city-event-overlay');
    await expect(overlay).toBeVisible();
    await overlay.locator('button:not([disabled])').first().click();
    await expect(overlay).toHaveCount(0);
  }
  await expect(page.locator('.ntr-card').filter({ hasText: 'Kuroba Marraine' })).toBeVisible();
}

export function diceResult(seed) {
  const state = new Uint32Array(4);
  let value = seed >>> 0;
  for (let index = 0; index < 4; index += 1) {
    value = (value + 0x9e3779b9) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
    state[index] = (mixed ^ (mixed >>> 16)) >>> 0;
  }
  const rotateLeft = (input, shift) => (input << shift) | (input >>> (32 - shift));
  const next = () => {
    const result = Math.imul(rotateLeft(Math.imul(state[1], 5), 7), 9) >>> 0;
    const shifted = state[1] << 9;
    state[2] ^= state[0];
    state[3] ^= state[1];
    state[1] ^= state[2];
    state[0] ^= state[3];
    state[2] ^= shifted;
    state[3] = rotateLeft(state[3], 11);
    return result / 0x100000000;
  };
  const first = Math.floor(next() * 6) + 1;
  const second = Math.floor(next() * 6) + 1;
  return first + second;
}

export async function playToCasino(request, page) {
  await openTsunade(page);
  await clickDialogue(page, 'Lui demander ce qui se passe');
  await waitQuestNode(request, 'ch1.tavern');
  await clickDialogue(page, 'Observer la table et les joueurs');
  await waitQuestNode(request, 'ch1.observed');
  await clickDialogue(page, 'Interroger la tavernière discrètement');
  await waitQuestNode(request, 'ch2.inquiry');
  await clickDialogue(page, 'Revenir parler à Tsunade');
  await waitQuestNode(request, 'ch2.reveal');
  await clickDialogue(page, 'Montre-moi le contrat');
  await waitQuestNode(request, 'ch3.lead');
  await clickDialogue(page, 'Repérer les entrées et les allées venues');
  await waitQuestNode(request, 'ch3.casino');
}

export async function playToChapterFive(request, page, chapterFourChoice = 'Demander à lire le contrat d’âme') {
  await goToStreets(page, request);
  await openMarraine(page);
  await clickDialogue(page, chapterFourChoice);
  await waitQuestNode(request, 'ch4.negotiation');
  await clickDialogue(page, 'Faire vérifier les comptes par les Ombres');
  await waitQuestNode(request, 'ch5.confrontation');
}
