import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const url = `${E2E_API}/dungeons/demo`;

test('capture physique de la Gelée dans la cave : PV initiaux, reprise, réserve, salle et remise unique', async ({ request, page }) => {
  test.setTimeout(120_000);

  let commandNumber = 0;
  async function state() {
    const response = await request.get(url);
    expect(response.ok()).toBe(true);
    return response.json();
  }
  async function saveSnapshot() {
    return JSON.parse((await (await request.get(`${url}/save`)).json()).save);
  }
  async function action(id, payload = {}) {
    const current = await state();
    const data = { ...payload, requestId: `slime-e2e-${++commandNumber}` };
    if (Number.isInteger(current.world?.revision)) data.expectedRevision = current.world.revision;
    const response = await request.post(`${url}/actions/${id}`, {
      data,
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  async function directAction(id, payload = {}) {
    const response = await request.post(`${url}/actions/${id}`, {
      data: { ...payload, requestId: `slime-e2e-${++commandNumber}` },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  async function roomAction(roomId, id, payload = {}) {
    const response = await request.post(`${E2E_API}/rooms/${roomId}/actions/${id}`, {
      data: { ...payload, requestId: `slime-e2e-${++commandNumber}` },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  async function resolvePendingCityEvent() {
    let response = await request.get(`${url}/town`);
    let current = await response.json();
    while (current.city.pendingEvent) {
      const event = current.city.pendingEvent;
      const choice = event.choices.find(item => item.enabled) ?? event.choices[0];
      expect(choice, `Aucun choix pour l’événement ${event.title}`).toBeTruthy();
      await action('city-resolve-event', { eventId: event.eventId, choiceId: choice.id });
      response = await request.get(`${url}/town`);
      current = await response.json();
    }
  }
  async function travel(destination) {
    await action('open-world-map');
    await action('world-travel', { destination });
    let current = await state();
    if (current.world.travel) {
      await action('world-resolve-travel', { encounterId: current.world.travel.id, choice: 'pass' });
      current = await state();
    }
    expect(current.world.position).toBe(destination);
  }

  await startCampaign(action);
  const saved = await saveSnapshot();
  saved.player.level = 10;
  const restored = await request.post(`${url}/save`, { data: { save: JSON.stringify(saved) } });
  expect(restored.ok(), await restored.text()).toBe(true);
  await travel('city');
  await action('enter-town-location', { locationId: 'slave-market' });
  const market = await (await request.get(`${url}/town/location`)).json();
  const offer = market.offers.find(item => item.action.enabled);
  expect(offer, 'Le marché doit proposer un esclave achetable').toBeTruthy();
  await action('purchase-market-slave', offer.action.payload);
  await action('back-to-town');
  await travel('helliyard');
  const companion = (await state()).urbanCompanions.find(candidate => candidate.available);
  expect(companion, 'La campagne doit fournir un accompagnateur disponible').toBeTruthy();
  await action('urban-select-companion', { slaveId: companion.id });

  await travel('city');
  await action('enter-town-location', { locationId: 'adventurers-guild' });
  await action('world-guild', { step: 'join' });
  await action('world-guild', { step: 'accept', contractId: 'cave-de-la-taverne' });
  await action('back-to-town');
  await action('city-explore', { district: 'tavern' });
  await resolvePendingCityEvent();
  await action('world-guild', { step: 'survey', contractId: 'cave-de-la-taverne' });

  let current = await state();
  expect(current.urbanBattle).toMatchObject({ monsterId: 'slime', contractId: 'cave-de-la-taverne', result: null });
  const jelly = current.urbanBattle.battle.actors.find(actor => actor.id === 'monster-slime');
  expect(jelly).toMatchObject({ hp: 45, maxHp: 45 });

  const battleSave = (await (await request.get(`${url}/save`)).json()).save;
  const resumedResponse = await request.post(`${url}/save`, { data: { save: battleSave } });
  expect(resumedResponse.ok(), await resumedResponse.text()).toBe(true);
  current = await state();
  expect(current.urbanBattle.battle.actors.find(actor => actor.id === 'monster-slime')).toMatchObject({ hp: 45, maxHp: 45 });

  // Resolve the complete encounter with the same simple-attack actions exposed by the UI.
  for (let turn = 0; turn < 40; turn += 1) {
    const urban = current.urbanBattle;
    if (urban.result !== null) break;
    const attack = urban.actions.find(item => item.enabled && item.payload?.action === 'simple-attack');
    if (attack) {
      current = (await directAction('urban-action', attack.payload)).dungeon;
      continue;
    }
    const endTurn = urban.actions.find(item => item.enabled && item.payload?.action === 'end-turn');
    if (endTurn) {
      current = (await directAction('urban-action', endTurn.payload)).dungeon;
      continue;
    }
    throw new Error('Le combat ne propose aucune action jouable pour continuer.');
  }
  expect(current.urbanBattle.result).toBe('victory');
  expect(current.urbanBattle.battle.outcome).toMatchObject({ type: 'raider-down', raiderId: 'monster-slime' });
  expect(current.urbanBattle.battle.actors.find(actor => actor.id === 'monster-slime').hp).toBe(0);

  await page.goto(pathToFileURL(resolve('build/apps/web/index.html')).href);
  await page.getByRole('link', { name: 'ouvrez le jeu' }).click();
  await expect(page.locator('.urban-combat')).toBeVisible();
  await page.locator('button[data-action-id="urban-capture"]').click();
  await expect.poll(async () => (await saveSnapshot()).world.guild.contracts['cave-de-la-taverne']).toBe('ready');
  await action('urban-leave');
  expect((await state()).urbanBattle).toBeNull();

  await travel('helliyard');
  current = await saveSnapshot();
  expect(current.world.capturedMonster).toBeNull();
  expect(current.dungeon.monsterReserve.some(monster => monster.monsterId === 'slime')).toBe(true);
  let floors = await (await request.get(`${url}/floors`)).json();
  let targetRoom = floors.find(room => room.built && room.actions.some(item =>
    item.id === 'place-monster' && item.payload?.occupantId === 'slime' && item.enabled));
  if (!targetRoom) {
    const occupiedRoom = floors.find(room => room.built && room.occupants.length > 0 && room.actions.some(item => item.id === 'remove-occupant' && item.enabled));
    expect(occupiedRoom, 'Une salle bâtie doit pouvoir recevoir la capture').toBeTruthy();
    await roomAction(occupiedRoom.id, 'remove-occupant');
    floors = await (await request.get(`${url}/floors`)).json();
    targetRoom = floors.find(room => room.built && room.actions.some(item =>
      item.id === 'place-monster' && item.payload?.occupantId === 'slime' && item.enabled));
  }
  expect(targetRoom, 'Une action de placement de la Gelée doit être disponible').toBeTruthy();
  const roomId = targetRoom.id;
  const placeAction = targetRoom.actions.find(item => item.id === 'place-monster' && item.payload?.occupantId === 'slime');
  await roomAction(roomId, 'place-monster', placeAction.payload);
  current = await state();
  floors = await (await request.get(`${url}/floors`)).json();
  expect(floors.find(room => room.id === roomId).occupants.some(occupant =>
    occupant.kind === 'monster' && occupant.label === 'Slime')).toBe(true);
  expect((await saveSnapshot()).dungeon.monsterReserve.some(monster => monster.monsterId === 'slime')).toBe(false);

  await travel('city');
  await action('enter-town-location', { locationId: 'adventurers-guild' });
  const before = await state();
  const guildBefore = await saveSnapshot();
  const goldBefore = BigInt(before.gold);
  const renownBefore = guildBefore.world.guild.renown;
  await action('world-guild', { step: 'claim', contractId: 'cave-de-la-taverne' });
  current = await state();
  const claimed = await saveSnapshot();
  expect(BigInt(current.gold) - goldBefore).toBe(30n);
  expect(claimed.world.guild.renown - renownBefore).toBe(1);
  expect(claimed.world.guild.contracts['cave-de-la-taverne']).toBe('claimed');
  const claimedGold = current.gold;
  const duplicate = await request.post(`${url}/actions/world-guild`, {
    data: { step: 'claim', contractId: 'cave-de-la-taverne', requestId: 'slime-duplicate-claim', expectedRevision: current.world.revision },
  });
  expect(duplicate.ok()).toBe(false);
  expect((await state()).gold).toBe(claimedGold);
});
