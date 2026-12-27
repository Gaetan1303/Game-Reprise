import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

test('les six pactes se concluent, progressent et se rompent depuis la fiche Héros', async ({ request, page }) => {
  test.setTimeout(90000);
  const url = E2E_API + '/dungeons/demo';
  async function post(path, data) {
    const response = await request.post(url + path, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  const action = (id, data = {}) => post('/actions/' + id, data);
  await startCampaign(action);
  const fixture = JSON.parse((await (await request.get(url + '/save')).json()).save);
  fixture.player.level = 10;
  fixture.player.sin.taint.lust = 45;
  fixture.player.soul.assimilated.push('beasts.frost-trace');
  fixture.player.soul.active.push('beasts.frost-trace');
  fixture.player.soul.coherence = 100;
  const tab = page.getByRole('tab', { name: 'Pactes', exact: true });
  for (const names of [['Désir insatiable', 'Convoitise liée', 'Voile de velours'],
    ['Jörmungandr-Caëlith', 'Mammon-Aurenthas', 'Surtur-Khorrath']]) {
    await post('/save', { save: JSON.stringify(fixture) });
    await action('open-hero');
    await page.goto('/');
    await tab.click();
    for (const name of names) {
      const row = page.locator('article').filter({ has: page.getByRole('heading', { name: new RegExp(name) }) }).last();
      for (const degree of [1, 2, 3]) {
        await expect(row).toContainText(degree * 5 + ' COH');
        await row.getByRole('button', { name: degree === 1 ? 'Confirmer le pacte' : 'Confirmer l’approfondissement' }).click();
        await expect(row).toContainText('Conclu · Degré ' + degree);
      }
      await row.getByText('Rompre le pacte', { exact: true }).click();
      await row.getByRole('button', { name: 'Confirmer la rupture' }).click();
      await expect(row.getByRole('button', { name: 'Confirmer le pacte' })).toBeEnabled();
    }
    const saved = JSON.parse((await (await request.get(url + '/save')).json()).save);
    expect(saved.player.soul.coherence).toBe(10);
    expect(saved.player.soul.resonanceResource).toBe(0);
  }
});
