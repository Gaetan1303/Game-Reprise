import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';

const api = E2E_API;

test('forge du domaine : réserve nominative, fabrication multiple, potions, pièges et sauvegarde', async ({ page, request }) => {
  test.setTimeout(300_000);
  const url = api + '/dungeons/demo';
  const post = async (path, data) => {
    const response = await request.post(url + path, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const action = (id, data = {}) => post('/actions/' + id, data);
  const read = async () => (await request.get(url)).json();
  const rawSave = async () => (await request.get(url + '/save')).json();
  const loadSave = async (fixture) => post('/save', { save: JSON.stringify(fixture) });

  // Résout tout raid / narration jusqu'au retour en gestion du domaine.
  const settleToManagement = async () => {
    for (let step = 0; step < 400; step += 1) {
      const state = await read();
      if (state.raid && !state.raid.complete) {
        const enabled = (state.actions ?? []).filter((a) => a.enabled);
        const pick = enabled.find((a) => ['continue-domination', 'perform-domination', 'resolve-capture'].includes(a.id))
          ?? enabled.find((a) => a.id === 'continue-trap')
          ?? enabled.find((a) => a.id === 'end-battle-turn')
          ?? enabled.find((a) => a.id === 'advance-raid')
          ?? enabled.find((a) => a.id === 'continue-raid')
          ?? enabled[0];
        expect(pick, 'Le raid en cours doit proposer au moins une action.').toBeDefined();
        const payload = { ...(pick.payload ?? {}) };
        if (pick.id === 'resolve-capture' && payload.choice === undefined) payload.choice = 'enslave';
        await action(pick.id, payload);
        continue;
      }
      if (state.raid?.complete) {
        await action('return-to-dungeon');
        continue;
      }
      if (state.narrative) {
        await action('narrative-continue', { stepId: state.narrative.stepId, revision: state.narrative.revision });
        continue;
      }
      return state;
    }
    throw new Error('Retour en gestion impossible après la journée.');
  };

  // 1. Nouvelle campagne, ouverture de l'écran Bâtiments, construction de l'atelier.
  await startCampaign(action);
  await action('open-buildings');
  await action('construct-building', { buildingId: 'workshop' });

  // 2. Ingrédients obtenus par les actions normales : journées de gestion
  //    (l'atelier produit 2 matériaux/jour, répartis sur les 9 matériaux nommés).
  for (let day = 0; day < 4; day += 1) {
    await action('end-day');
    await settleToManagement();
  }
  await action('open-buildings');
  let state = await read();
  // 20 de départ − 10 (atelier) + 8 (production 2/jour × 4 journées) = 18.
  expect(state.materials).toBe(18);
  const reserve = (id) => state.forge.items.find((item) => item.id === id)?.quantity ?? 0;
  // La rotation reprend après les 20 crédits initiaux : les 8 unités produites
  // parcourent les 9 matériaux et complètent eau, herbes et cristal.
  expect(reserve('spring-water')).toBeGreaterThanOrEqual(3);
  expect(reserve('healing-herb')).toBeGreaterThanOrEqual(3);
  expect(reserve('arcane-crystal')).toBeGreaterThanOrEqual(3);
  // Le charbon est le neuvième crédit après la construction de l'atelier.
  expect(reserve('charcoal')).toBe(0);
  await action('end-day');
  await settleToManagement();
  await action('open-buildings');
  state = await read();
  expect(reserve('charcoal')).toBe(1);

  // 3. Chaîne de fabrication par actions normales : solvant → extrait → teinture de mana.
  const goldBeforeChain = BigInt(state.gold);
  await action('craft-domain-item', { recipeId: 'alchemy-distilled-solvent' });
  await action('craft-domain-item', { recipeId: 'alchemy-herbal-extract' });
  await action('craft-domain-item', { recipeId: 'alchemy-mana-tincture' });
  state = await read();
  expect(reserve('mana-tincture')).toBe(1);
  expect(BigInt(state.gold)).toBe(goldBeforeChain - 20n);

  // 4. Navigateur : réserve nominative avec onglets Types, bouton Boire, journal.
  await page.goto('/');
  // Carte de recette identifiée par son titre h4 (le nom peut figurer en ingrédient d'autres cartes).
  const recipeCard = (name) => page.locator('.forge-recipe-card').filter({ has: page.locator('h4', { hasText: name }) });
  // POST /save remet la vue sur main-menu : il faut rouvrir « Bâtiments et atelier ».
  const openForge = async () => {
    await page.locator('button[data-action-id="open-buildings"]').click();
    await expect(page.locator('.forge-section')).toBeVisible();
  };
  await expect(page.locator('.forge-section')).toBeVisible();
  // Onglet par défaut de la réserve : Matériaux.
  await expect(page.locator('.forge-stock .forge-tabs button[aria-pressed="true"]')).toHaveText('Matériaux');
  await expect(page.locator('.forge-item-row', { hasText: 'Minerai de fer' })).toBeVisible();
  // Onglet Consommables : la teinture apparaît avec son bouton Boire.
  await page.locator('.forge-stock .forge-tabs button', { hasText: 'Consommables' }).click();
  const tinctureRow = page.locator('.forge-item-row', { hasText: 'Teinture de mana' });
  await expect(tinctureRow).toBeVisible();
  await expect(tinctureRow).toContainText('× 1');
  // Onglets Disciplines du catalogue : Alchimie filtre les recettes.
  await page.locator('.forge-recipes .forge-tabs button', { hasText: 'Alchimie' }).click();
  await expect(recipeCard('Teinture de mana')).toBeVisible();
  await expect(recipeCard('Lingot de fer')).toBeHidden();
  // Journal : une entrée par fabrication.
  await expect(page.locator('.forge-history li')).toHaveCount(3);

  // 5. Potion buvable : d'abord mana plein (motif serveur), puis mana baissé.
  const fixture = JSON.parse((await rawSave()).save);
  fixture.player.mana = 10;
  await loadSave(fixture);
  await page.reload();
  await openForge();
  await page.locator('.forge-stock .forge-tabs button', { hasText: 'Consommables' }).click();
  const fullDrink = page.locator('.forge-item-row', { hasText: 'Teinture de mana' })
    .locator('button[data-action-id="use-domain-consumable"]');
  await expect(fullDrink).toBeDisabled();
  const manaReason = fullDrink.locator('..').locator('.disabled-reason');
  await expect(manaReason).toBeHidden();
  await fullDrink.locator('..').click();
  await expect(manaReason).toBeVisible();
  await expect(manaReason).toHaveText('Votre mana est déjà plein.');
  await fullDrink.locator('..').click();
  await expect(manaReason).toBeHidden();
  // Mana baissé : double clic = une seule consommation.
  fixture.player.mana = 4;
  await loadSave(fixture);
  await page.reload();
  await openForge();
  await page.locator('.forge-stock .forge-tabs button', { hasText: 'Consommables' }).click();
  const drinkable = page.locator('.forge-item-row', { hasText: 'Teinture de mana' })
    .locator('button[data-action-id="use-domain-consumable"]');
  await expect(drinkable).toBeEnabled();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('.forge-item-row button[data-action-id="use-domain-consumable"]')]
      .find((candidate) => !candidate.disabled);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await expect.poll(async () => (await read()).mana).toBe(6); // +2, une seule fois
  await expect.poll(async () => (await read()).forge.items.find((item) => item.id === 'mana-tincture')?.quantity).toBe(0);

  // 6. MAX serveur : fabrication multiple en un clic, une entrée de journal par unité.
  const maxFixture = JSON.parse((await rawSave()).save);
  maxFixture.domainInventory.stacks = [
    { definitionId: 'iron-ore', quantity: 15 },
    { definitionId: 'charcoal', quantity: 5 },
    { definitionId: 'hardwood', quantity: 3 },
    { definitionId: 'hemp-fiber', quantity: 3 },
    { definitionId: 'cured-hide', quantity: 3 },
    { definitionId: 'healing-herb', quantity: 3 },
    { definitionId: 'spring-water', quantity: 3 },
    { definitionId: 'sulfur', quantity: 3 },
    { definitionId: 'arcane-crystal', quantity: 3 },
  ];
  maxFixture.dungeon.materials = 41;
  await loadSave(maxFixture);
  // Recharger une partie pendant le cycle doit démonter le poste précédent.
  await page.reload();
  await openForge();
  await page.evaluate(save => localStorage.setItem('game-reprise-save-v1', JSON.stringify(save)), maxFixture);
  await recipeCard('Lingot de fer').locator('[data-action-id="craft-domain-item"]').click();
  await expect(page.locator('.craft-stage .run')).toHaveCount(1);
  await page.locator('#settings-button').click();
  await page.locator('#settings-dialog').getByRole('button', { name: 'Charger depuis ce navigateur' }).click();
  await expect(page.locator('.craft-stage')).toHaveCount(0);
  await page.locator('#close-settings-dialog').click();
  await openForge();
  await expect(page.locator('.craft-stage .result')).toBeEmpty();
  await page.locator('.realm-log summary').click();
  await expect(page.locator('.realm-log li').filter({ hasText: '+1 Lingot' })).toHaveCount(0);
  await loadSave(maxFixture);
  const goldBeforeMax = BigInt((await read()).gold);
  await page.reload();
  await openForge();
  const ingotCard = recipeCard('Lingot de fer');
  await expect(ingotCard).toBeVisible();
  await page.locator('.forge-stock [data-filter="trap"]').click();
  await expect(page.locator('.forge-item-row[data-kind="trap"]').first()).toBeVisible();
  await page.route('**/actions/craft-domain-item', route => route.fulfill({
    status: 400, json: { error: 'Réserve refusée' },
  }), { times: 1 });
  await ingotCard.locator('[data-action-id="craft-domain-item"]').click();
  await expect(page.locator('.realm-context')).toContainText('Réserve refusée');
  await expect(page.locator('.craft-stage .result')).toBeEmpty();
  await expect(page.locator('.craft-stage .run')).toHaveCount(0);
  await expect(ingotCard.locator('button[data-action-id="craft-domain-item"]')).toBeEnabled();
  const maxButton = ingotCard.locator('button.forge-max');
  await expect(maxButton).toHaveText(/MAX \(5\)/); // min(15/3, 5/1) — autorité serveur
  await maxButton.click();
  await expect(ingotCard.locator('input.forge-quantity-input')).toHaveValue('5');
  // Le serveur a validé le lot mais le navigateur perd la première réponse.
  const attempts = [];
  await page.route('**/actions/craft-domain-item', async route => {
    attempts.push(route.request().postDataJSON().commandId);
    if (attempts.length === 1) {
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort();
    } else await route.continue();
  });
  await ingotCard.locator('button[data-action-id="craft-domain-item"]').click();
  await expect.poll(async () => (await read()).forge.items.find((item) => item.id === 'iron-ingot')?.quantity).toBe(5);
  await expect.poll(async () => BigInt((await read()).gold)).toBe(goldBeforeMax - 50n); // 10 or × 5, débit unique
  await expect.poll(async () => (await read()).forge.history.length).toBe(8); // 3 + 5 entrées
  await expect(page.locator('.forge-history li')).toHaveCount(8);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toBeTruthy();
  expect(attempts[1]).toBe(attempts[0]);
  await expect(page.locator('.forge-stock [data-filter="trap"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.craft-stage .run')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.craft-stage .run')).toHaveCount(0);
  await page.locator('.realm-log summary').click();
  await expect(page.locator('.realm-log li').filter({ hasText: '+5 Lingot' })).toHaveCount(1);
  await page.locator('.realm-log select').selectOption({ label: 'Refus' });
  await expect(page.locator('.realm-log li')).toContainText('Réserve refusée');
  await expect(page.locator('.craft-stage .result')).toContainText('+5 Lingot de fer', { timeout: 10000 });
  await expect(page.locator('.craft-stage .chip')).toHaveText(['15 × Minerai de fer', '5 × Charbon de bois']);
  expect((await read()).materials).toBe(21);
  await expect(ingotCard.locator('button[data-action-id="craft-domain-item"]')).toBeDisabled(); // réserve épuisée

  // 7. Stock insuffisant : refus serveur explicite, rien n'est écrit.
  const before = await read();
  const refused = await request.post(`${url}/actions/craft-domain-item`, { data: { recipeId: 'forge-iron-ingot' } });
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('insuffisants');
  expect((await read()).forge.history.length).toBe(before.forge.history.length);

  // 8. Piège fabriqué installable depuis la réserve, sans deuxième paiement.
  await action('craft-domain-item', { recipeId: 'forge-iron-spikes' });
  await action('craft-domain-item', { recipeId: 'forge-rope' });
  await action('craft-domain-item', { recipeId: 'trapwork-snare' });
  state = await read();
  expect(state.forge.items.find((item) => item.id === 'trap:snare')?.quantity).toBe(1);
  const goldBeforePlace = BigInt(state.gold);
  const floors = await (await request.get(`${url}/floors?category=dungeon_floor`)).json();
  const targetRoom = floors.find((room) => room.actions.some((a) => a.id === 'place-trap' && a.payload?.occupantId === 'snare' && a.enabled));
  expect(targetRoom, 'Une salle doit accepter le collet fabriqué.').toBeDefined();
  const placedResponse = await request.post(`${api}/rooms/${targetRoom.id}/actions/place-trap`, { data: { occupantId: 'snare' } });
  expect(placedResponse.ok(), await placedResponse.text()).toBe(true);
  state = await read();
  expect(state.forge.items.find((item) => item.id === 'trap:snare')?.quantity ?? 0).toBe(0); // pris de la réserve
  expect(BigInt(state.gold)).toBe(goldBeforePlace); // aucun second paiement
  const placedFloors = await (await request.get(`${url}/floors?category=dungeon_floor`)).json();
  const placed = placedFloors.find((room) => room.id === targetRoom.id);
  expect(placed.occupants.some((occupant) => occupant.kind === 'trap' && occupant.label === 'Snare' && occupant.armed)).toBe(true);

  // 9. Migration d'une vieille sauvegarde : compteur générique → matériaux nommés, sans geste joueur.
  const legacy = JSON.parse((await rawSave()).save);
  delete legacy.materialsVersion;
  delete legacy.materialCursor;
  delete legacy.domainInventory;
  legacy.dungeon.materials = 30;
  await loadSave(legacy);
  state = await read();
  expect(state.materials).toBe(30);
  const namedTotal = state.forge.items
    .filter((item) => item.kind === 'material' && item.id !== 'trap:snare')
    .reduce((total, item) => total + item.quantity, 0);
  expect(namedTotal).toBe(30);
  await page.reload();
  await openForge();
  await expect(page.locator('.forge-item-row', { hasText: 'Minerai de fer' })).toContainText('× 4');
  // La sauvegarde/recharge conserve le stock et le journal (idempotent).
  await expect(page.locator('.forge-history li')).toHaveCount(11); // 3 + 5 + spikes + corde + collet
  await expect(page.locator('.forge-history li', { hasText: 'Teinture de mana' })).toHaveCount(1);
});
