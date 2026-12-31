import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

test('la carte active les domaines et conserve la région après sauvegarde', async ({ request, page }, info) => {
  const base = E2E_API + '/dungeons/demo';
  const action = async (id, data = {}) => {
    const response = await request.post(base + '/actions/' + id, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  await startCampaign(action);
  await action('open-world-map');
  await page.goto('/');
  const panel = page.locator('.versus');
  await panel.getByLabel('Nombre de rivaux').fill('2');
  await panel.getByRole('button', { name: 'Générer la région' }).click();
  await expect(panel.getByText('Zone à reconnaître')).toHaveCount(2);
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
