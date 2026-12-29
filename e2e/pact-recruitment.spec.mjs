import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;
const dungeon = `${api}/dungeons/demo`;

async function post(request, path, data) {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

/** Héros en ville, Villageoise connue, niveau élevé pour tenir le combat LUST. */
async function setupCityVillageoise(request) {
  const saved = await (await request.get(`${dungeon}/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.player.level = 20;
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

/** Mène un combat urbain à une victoire LUST (PNJ vivante, luxure max). */
async function winLustBattle(request, action, npcId) {
  await action('urban-start', { npcId });
  for (let turn = 0; turn < 60; turn += 1) {
    const { urbanBattle } = await (await request.get(dungeon)).json();
    if (urbanBattle.phase !== 'fighting') break;
    const move = urbanBattle.actions.find(a => a.enabled && a.payload?.action === 'lust-impulse')
      ?? urbanBattle.actions.find(a => a.enabled && a.payload?.action === 'end-turn');
    expect(move, 'aucune action de combat disponible').toBeDefined();
    await action(move.id, move.payload);
  }
  const { urbanBattle } = await (await request.get(dungeon)).json();
  expect(urbanBattle.detail).toBe('lust-victory');
  expect(urbanBattle.phase).toBe('awaiting-resolution');
  return urbanBattle;
}

test('parcours pacte : victoire LUST → pacte scellé → résidente liée + contrat, avec reprise après sauvegarde', async ({ request }) => {
  test.setTimeout(120_000);
  const action = (id, data = {}) => post(request, `/dungeons/demo/actions/${id}`, data);
  const read = async () => (await request.get(dungeon)).json();
  await startCampaign(action);
  await setupCityVillageoise(request);

  const battle = await winLustBattle(request, action, 'villageoise');
  const battleId = battle.id;

  // Le chemin hérité « recruit » n'est plus présenté : pacte + Refuser.
  const labels = battle.actions.map(a => a.label);
  expect(labels).toContain('Sceller un pacte d’âme');
  expect(labels).toContain('Décliner');
  expect(labels).not.toContain('Accepter le recrutement');

  // Proposition → contrat → scène symbolique → conclusion.
  await action('urban-pact-start', { battleId });
  let state = await read();
  expect(state.urbanBattle.pact.step).toBe('contract');
  const contractAction = state.urbanBattle.actions.find(a => a.id === 'urban-pact-contract');
  expect(contractAction).toBeDefined();
  await action('urban-pact-contract', contractAction.payload);

  state = await read();
  expect(state.urbanBattle.pact.step).toBe('scene');
  const sceneAction = state.urbanBattle.actions.find(a => a.id === 'urban-pact-scene' && !a.payload.requiresConsent);
  expect(sceneAction).toBeDefined();

  // Sauvegarde/reprise à l'étape scène.
  const savedMid = JSON.parse((await (await request.get(`${dungeon}/save`)).json()).save);
  await post(request, '/dungeons/demo/save', { save: JSON.stringify(savedMid) });
  state = await read();
  expect(state.urbanBattle.pact.step).toBe('scene');

  await action('urban-pact-scene', sceneAction.payload);
  state = await read();
  expect(state.urbanBattle.pact.step).toBe('confirm');
  const conclude = state.urbanBattle.actions.find(a => a.id === 'urban-pact-conclude');
  expect(conclude).toBeDefined();
  await action('urban-pact-conclude', conclude.payload);

  // Résidente liée + contrat urbain, directement hébergée (pas de transfert en attente).
  state = await read();
  expect(state.urbanBattle.phase).toBe('resolved');
  expect(state.urbanBattle.pact).toBeNull();
  const saved = JSON.parse((await (await request.get(`${dungeon}/save`)).json()).save);
  expect(saved.urbanRegistry.resolutions).toHaveLength(1);
  expect(saved.urbanRegistry.resolutions[0].transfer).toBe('housed');
  expect(saved.urbanRegistry.contracts).toHaveLength(1);
  expect(saved.urbanRegistry.contracts[0].active).toBe(true);
});
