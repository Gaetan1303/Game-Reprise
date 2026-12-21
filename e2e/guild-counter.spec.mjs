import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

test('le comptoir reprend les rapports dans l’ordre après la capture de la Réceptionniste', async ({ request, page }) => {
  const url = E2E_API + '/dungeons/demo';
  async function post(path, data) {
    const response = await request.post(url + path, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  const action = (id, data = {}) => post('/actions/' + id, data);
  const read = async () => (await request.get(url)).json();
  const save = async () => (await request.get(url + '/save')).json();
  await startCampaign(action);
  const fixture = JSON.parse((await save()).save);
  const locationId = 'adventurers-guild';
  const contracts = ['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir'];
  fixture.player.level = 20;
  fixture.city.minuteOfDay = 600;
  Object.assign(fixture.world, {
    position: 'city', district: locationId, service: locationId,
    visited: [...new Set([...fixture.world.visited, 'city'])],
  });
  fixture.world.knownNpcs.receptionist = locationId;
  fixture.world.guild.status = 'member';
  fixture.world.guild.contracts = Object.fromEntries(contracts.map(id => [id, 'ready']));
  await post('/save', { save: JSON.stringify(fixture) });
  const claim = async contractId => action('world-guild', {
    requestId: 'claim-' + contractId, expectedRevision: (await read()).world.revision, step: 'claim', contractId,
  });
  await claim(contracts[0]);
  await claim(contracts[1]);
  await page.goto('/');
  const talk = page.getByRole('button', { name: /Parler à la Réceptionniste · remise/ });
  await expect(talk).toBeVisible();
  await action('urban-start', { npcId: 'receptionist' });
  for (let turn = 0; turn < 30; turn++) {
    const { urbanBattle } = await read();
    if (urbanBattle.phase !== 'fighting') break;
    const move = urbanBattle.actions.find(a => a.enabled && a.payload.action === 'attack') ??
      urbanBattle.actions.find(a => a.enabled && a.payload.action === 'simple-attack') ??
      urbanBattle.actions.find(a => a.enabled && a.payload.action === 'end-turn');
    await action(move.id, move.payload);
  }
  const capture = (await read()).urbanBattle.actions.find(a => a.payload?.choice === 'capture');
  await action(capture.id, capture.payload);
  await action('urban-leave');
  await post('/save', { save: (await save()).save });
  await action('enter-town-location', { locationId });
  await page.reload();
  await expect(talk).toHaveCount(0);
  const panel = page.locator('.guild-counter');
  for (const id of contracts) {
    if (id === contracts[2]) {
      await claim(id);
      await page.reload();
    }
    const { counter, renown } = (await read()).world.guild;
    expect(counter.contractId).toBe(id);
    await expect(panel.getByRole('heading')).toContainText(counter.title);
    await expect(panel.getByRole('button')).toHaveCount(counter.actions.length);
    await panel.getByRole('button').first().click();
    await expect.poll(async () => (await read()).world.guild.counter?.contractId).not.toBe(id);
    expect((await read()).world.guild.renown).toBe(renown);
  }
  await expect(panel).toHaveCount(0);
  expect((await read()).world.guild.pendingTurnIn).toBe(false);
});
