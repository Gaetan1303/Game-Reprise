import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

async function prepareMap(request) {
  const base = E2E_API + '/dungeons/demo';
  const action = async (id, data = {}) => {
    const response = await request.post(base + '/actions/' + id, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  await startCampaign(action);
  return { base, action };
}

test('la carte active les domaines et conserve la région après sauvegarde', async ({ request, page }, info) => {
  const { base, action } = await prepareMap(request);
  await action('open-world-map');
  await page.goto('/');
  const panel = page.locator('.versus');
  await panel.getByLabel('Nombre de rivaux').fill('2');
  await panel.getByRole('button', { name: 'Générer la région' }).click();
  await expect(panel.getByText('Zone à reconnaître')).toHaveCount(2);
  await expect(panel.getByText('Un agent disponible à Helliyard est requis.')).toHaveCount(2);
  await panel.getByRole('button', { name: 'Avancer d’une heure' }).click();
  await expect(page.locator('body')).toContainText('09:00');
  const save = (await (await request.get(base + '/save')).json()).save;
  const snapshot = JSON.parse(save);
  expect(snapshot.versus.domains.value).toHaveLength(2);
  expect(snapshot.versus.domains.value.some(([, domain]) => domain.dungeon.workforce.orders.length)).toBe(true);
  await panel.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: info.outputPath('region.png'), animations: 'disabled' });
  expect((await request.post(base + '/save', { data: { save } })).ok()).toBe(true);
  await action('open-world-map');
  await page.reload();
  await expect(panel.getByText('Zone à reconnaître')).toHaveCount(2);
});

test('reconnaissance, invasion, occupation et administration depuis la carte', async ({ request, page }, info) => {
  test.setTimeout(90000);
  const base = E2E_API + '/dungeons/demo';
  const save = async () => JSON.parse((await (await request.get(base + '/save')).json()).save);
  // Le prologue vide Helliyard. Préparer une partie avec les résidents du donjon initial.
  const { createGameState, exportSave } = await import('../build/apps/api/src/gameState.js');
  const initial = JSON.parse(exportSave(createGameState()));
  const { action } = await prepareMap(request);
  const fixture = await save();
  fixture.dungeon.slaves = initial.dungeon.slaves;
  for (const [id, person] of initial.dungeon.characters.value) {
    if (initial.dungeon.slaves.value.some(([, slave]) => slave.characterId === id)) {
      fixture.dungeon.characters.value.push([id, person]);
    }
  }
  expect((await request.post(base + '/save', { data: { save: JSON.stringify(fixture) } })).ok()).toBe(true);
  await action('open-world-map');
  await page.goto('/');
  const panel = page.locator('.versus');
  const button = name => panel.getByRole('button', { name }).first();
  const click = async name => {
    await expect(button(name)).toBeVisible();
    const pending = page.waitForResponse(r => r.url().includes('/actions/versus-'));
    await button(name).click();
    const response = await pending;
    expect(response.ok(), await response.text()).toBe(true);
  };
  await panel.getByLabel('Nombre de rivaux').fill('1');
  await click('Générer la région');
  for (let attempt = 0; attempt < 3 && !await button('Envahir').isVisible(); attempt++) {
    await click('Reconnaître');
    await expect(panel.getByText('Reconnaissance en cours')).toBeVisible();
    await click('Avancer d’une heure');
    await click('Avancer d’une heure');
    await expect(panel.getByText('Reconnaissance en cours')).toHaveCount(0);
  }
  await click('Envahir en groupe');
  await expect(panel.locator('.versus-campaign')).toContainText('Trajet · 95 min');
  await click('Avancer d’une heure');
  await expect(panel.locator('.versus-campaign')).toContainText('Trajet · 35 min');
  await click('Avancer d’une heure');
  await click('Tour suivant');
  await expect(panel.locator('.versus-campaign')).toContainText('floor-1');
  await click('Tour suivant');
  await expect(panel.locator('.versus-campaign')).toContainText('Tour 1');
  await click('Attaquer');
  await expect(panel.locator('.versus-campaign')).toContainText('Tour 1');
  await panel.getByText('Journal de campagne').click();
  await expect(panel.locator('.versus-campaign details')).toContainText(/→ .* · \d+ dégâts/);
  await click('Résoudre automatiquement');
  await click('Occuper');
  await click('Gérer directement');
  await expect(button('Déléguer')).toBeVisible();
  await expect(panel.getByText('Atelier · Terminé')).toBeVisible();
  await expect(button('Carrière')).toBeVisible();
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('occupation.png'), animations: 'disabled' });
  const snapshot = await save();
  expect(snapshot.versus.domains.value[0][1].direct).toBe(true);
  expect(snapshot.versus.campaigns[0].outcome).toBe('occupy');
  expect(snapshot.versus.campaigns[0].lossReport.units).toHaveLength(2);
  expect(snapshot.versus.emptySites.value).toHaveLength(1);
  expect((await request.post(base + '/save', { data: { save: JSON.stringify(snapshot) } })).ok()).toBe(true);
  await action('open-world-map');
  await page.reload();
  await expect(panel.getByText('Aucun donjon repéré')).toBeVisible();
  await expect(button('Déléguer')).toBeVisible();
});
