import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

test('intendance, chantier, planning et fabrication autonome', async ({ page, request }, info) => {
  test.setTimeout(120000);
  const base = E2E_API + '/dungeons/demo';
  const action = async (id, data = {}) => {
    const response = await request.post(base + '/actions/' + id, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const button = id => page.locator('button[data-action-id="' + id + '"]').first();
  const screenshot = async name => page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await startCampaign(action);
  // Le prologue commence sans résidents. Préparer une victoire physique puis utiliser la résolution normale.
  const fixture = JSON.parse((await (await request.get(base + '/save')).json()).save);
  for (const [, room] of fixture.dungeon.rooms.value) {
    for (const occupant of room.occupants) {
      if (occupant.kind === 'monster') Object.assign(occupant, { attack: 150, hp: 500, maxHp: 500 });
    }
  }
  await request.post(base + '/save', { data: { save: JSON.stringify(fixture) } });
  await action('end-day');
  for (let step = 0; step < 400; step++) {
    const dto = await (await request.get(base)).json();
    if (dto.raid.complete) break;
    if (dto.capturePending) await action('resolve-capture', { choice: 'enslave' });
    else {
      const enabled = dto.actions.filter(a => a.enabled);
      const next = ['continue-trap', 'end-battle-turn', 'advance-raid', 'continue-raid', 'trigger-trap']
        .map(id => enabled.find(a => a.id === id)).find(Boolean);
      expect(next).toBeDefined();
      await action(next.id, next.payload);
    }
  }
  await action('return-to-dungeon');
  await action('open-buildings');
  await page.goto('/');
  await button('workforce-enable').click();
  await expect(button('workforce-wait')).toBeVisible();
  await expect(page.locator('.workforce')).toContainText('Disponibles1');
  await page.locator('[data-building-id="workshop"] button').click();
  await expect(page.locator('.workforce-orders')).toContainText('En attente');
  const wait = async () => {
    const response = page.waitForResponse(r => r.url().endsWith('/actions/workforce-wait'));
    await button('workforce-wait').click();
    const result = await response;
    expect(result.ok(), await result.text()).toBe(true);
    const data = (await result.json()).dungeon.workforce;
    await expect(page.locator('.workforce')).toContainText(Math.floor(data.minute / 60) + ':00');
  };
  await wait();
  await expect(page.locator('.workforce-orders')).toContainText('En cours');
  await page.locator('.workforce-orders').evaluate(node => node.scrollIntoView({ block: 'center' }));
  await screenshot('chantier');
  for (let i = 0; i < 3; i++) {
    await wait();
  }
  await expect(page.locator('.workforce-orders')).toContainText('Terminé');
  const recipe = page.locator('[data-recipe="forge-leather-strap"]');
  await recipe.locator('[data-action-id="workforce-craft"]').click();
  await expect(page.locator('.workforce-orders')).toContainText('Sangle de cuir');
  await wait();
  await expect(page.locator('.workforce-orders')).toContainText('En cours');
  await page.locator('.workforce-orders').evaluate(node => node.scrollIntoView({ block: 'center' }));
  await screenshot('atelier');
  await action('open-slave-rooms');
  await page.reload();
  const career = page.locator('.slave-card .forge-panel').first();
  await career.locator('summary').click();
  await career.getByText('Ajouter une plage').click();
  await career.getByLabel('Activité', { exact: true }).selectOption('rest');
  await career.locator('[data-action-id="workforce-schedule"]').click();
  await expect.poll(async () => (await (await request.get(base)).json()).workforce.residents[0].shifts.length).toBe(1);
  await career.locator('summary').click();
  await career.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await screenshot('resident');
  await page.locator('.workforce').scrollIntoViewIfNeeded();
  await screenshot('intendance');
});
