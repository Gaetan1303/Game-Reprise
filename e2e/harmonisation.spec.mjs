import { test, expect, E2E_API, startCampaign } from './fixtures.mjs';
import { startCityCampaign, readFixture, writeFixture } from './tsunade-helpers.mjs';
import { readFile } from 'node:fs/promises';

test('Parcours du domaine, du piège et du combat avec les commandes du serveur', async ({ request, page }, info) => {
  test.setTimeout(120000);
  const url = E2E_API + '/dungeons/demo';
  const read = async () => (await request.get(url)).json();
  const compare = async (name, actions) => {
    const reference = await readFile(new URL('../docs/implementation/ui-ux-v1/' + name + '.json', import.meta.url), 'utf8');
    expect(actions).toEqual(JSON.parse(reference));
  };
  const action = async (id, data = {}) => {
    const response = await request.post(url + '/actions/' + id, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const capture = async (name, selector) => {
    await expect(page.locator(selector).first()).toBeVisible();
    await page.evaluate(async () => {
      const images = [...document.images].filter(image => {
        const box = image.getBoundingClientRect();
        return box.width && box.top < window.innerHeight && box.bottom > 0;
      });
      for (const image of images) image.loading = 'eager';
      await Promise.allSettled(images.map(image => image.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
  };
  await startCampaign(action);
  await page.goto('/');
  await capture('domaine', '.helliyard-dashboard');
  for (const [id, name] of [['open-buildings','atelier'], ['open-dungeon-manager','donjon'], ['open-inventory','inventaire']]) {
    await page.locator('button[data-action-id="' + id + '"]').first().click();
    await expect(page.locator('#screen')).not.toHaveAttribute('data-view', 'main-menu');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await capture(name, '#screen');
    await page.locator('#primary-navigation [data-action-id="main-menu"]').click();
    await expect(page.locator('.helliyard-dashboard')).toBeVisible();
  }
  await action('end-day');
  let trapSeen = false;
  for (let step = 0; step < 60; step++) {
    const state = await read();
    const raid = state.raid;
    if (state.narrative) await action('narrative-continue', { stepId: state.narrative.stepId, revision: state.narrative.revision });
    else if (raid.steps === 0 && raid.currentRoom === null && raid.blockedReason === null) {
      await page.reload();
      const entrance = page.locator('.raid-at-entrance');
      const start = entrance.getByRole('button', { name: 'Lancer le raid' });
      await expect(start).toBeEnabled();
      const portrait = entrance.locator('.raider-portrait');
      await expect(portrait).toBeVisible();
      await expect.poll(() => portrait.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator('[data-action-id="advance-raid"]')).toHaveCount(1);
      for (const [width, height] of [[1280,720], [390,844]]) {
        await page.setViewportSize({ width, height });
        await expect(start).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await capture('entree-' + width, '.raid-at-entrance');
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await expect(entrance.locator('.raid-journal')).toHaveCSS('position', 'static');
      await entrance.getByRole('button', { name: 'LUST', exact: true }).click();
      const lust = page.getByRole('dialog', { name: 'LUST' });
      const spank = lust.locator('button[aria-label*="Spank"]');
      await expect(spank).toBeDisabled();
      const reason = spank.locator('..').locator('.disabled-reason');
      await expect(reason).toBeHidden();
      await spank.locator('..').click();
      await expect(reason).toBeVisible();
      await expect(lust).toContainText(state.actions.find(a => a.payload?.spellId === 'spank').disabledReason);
      await page.keyboard.press('Escape');
      await expect(lust).toHaveCount(0);
      const response = page.waitForResponse(r => r.url().endsWith('/actions/advance-raid'));
      await start.click();
      expect((await response).ok()).toBe(true);
      await expect(entrance).toHaveCount(0);
    }
    else if (raid.blockedReason !== null) await action('continue-raid');
    else if (raid.trapEncounter) {
      if (raid.trapPhase === 'selection') {
        await page.reload();
        await capture('piege', '.trap-tactical-screen');
        await action('trigger-trap', { trapId: raid.trapArsenal.find(t => t.enabled).id });
      } else if (raid.trapPhase === 'trap') await action('continue-trap');
      else {
        if (raid.trapPhase === 'hero') {
          await page.reload();
          await capture('intervention', '.trap-primary button');
          await compare('piege', state.actions);
          const power = page.getByRole('button', { name: 'Héritages', exact: true });
          await power.focus();
          await page.keyboard.press('Enter');
          const dialog = page.getByRole('dialog', { name: 'Héritages' });
          await expect(dialog.getByRole('button', { name: /Marque écarlate/ })).toBeEnabled();
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
          await expect(power).toBeFocused();
          expect(await read()).toEqual(state);
          trapSeen = true;
        }
        await action('end-battle-turn');
      }
    } else if (raid.battle) {
      expect(trapSeen).toBe(true);
      await page.reload();
      await capture('raid', '.battle-action-grid');
      await compare('raid', raid.battle.actions);
      const dock = page.locator('.battle-action-grid');
      const turn = page.locator('button[data-action-id="end-battle-turn"]');
      for (const [width, height] of [[1280,720], [1366,768], [1920,1080], [2560,1440], [390,844]]) {
        await page.setViewportSize({ width, height });
        await expect(turn).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await capture('raid-' + width, '.battle-action-grid');
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      const displayed = [];
      for (const button of await dock.locator('button').all()) {
        await button.click();
        const choices = page.locator('.battle-action-dialog-choices');
        displayed.push(...await choices.locator('button[data-action-id]').evaluateAll(nodes =>
          nodes.map(node => [node.dataset.actionId, node.disabled, node.parentElement.querySelector('.disabled-reason')?.textContent ?? ''])));
        for (const blocked of await choices.locator('button:disabled').all()) {
          const hint = blocked.locator('..').locator('.disabled-reason');
          if (await hint.count()) {
            await expect(hint).toBeHidden();
            await blocked.locator('..').press('Enter');
            await expect(hint).toBeVisible();
            await blocked.locator('..').press('Space');
            await expect(hint).toBeHidden();
          }
        }
      }
      const expected = raid.battle.actions.filter(a => a.id !== 'end-battle-turn')
        .map(a => [a.id, !a.enabled, a.enabled ? '' : a.disabledReason]);
      expect(displayed.sort()).toEqual(expected.sort());
      await dock.getByRole('button', { name: /Magie/ }).click();
      await expect(page.locator('button').filter({ hasText: /Mending Light/ })).toBeDisabled();
      await expect(page.getByRole('button', { name: /Ember Bolt/ })).toBeEnabled();
      const spell = raid.battle.actions.find(a => a.payload?.spellId === 'blood.crimson-mark');
      const cast = page.getByRole('button', { name: /Marque écarlate/ });
      await expect(cast).toBeEnabled();
      const sent = page.waitForRequest(r => r.url().endsWith('/actions/cast-spell'));
      await cast.click();
      expect((await sent).postDataJSON()).toEqual({ ...spell.payload, commandId: expect.any(String) });
      await page.locator('.action-scene').getByRole('button', { name: 'Continuer' }).click();
      await expect(cast).toHaveCount(0);
      await expect(turn).toBeEnabled();
      const response = page.waitForResponse(r => r.url().endsWith('/actions/end-battle-turn'));
      await turn.click();
      expect((await response).ok()).toBe(true);
      return;
    } else await action('advance-raid');
  }
  throw new Error('Combat du donjon non atteint');
});

test('Ville · filtrer les cibles et lancer un sort hérité sur le PNJ', async ({ request, page }) => {
  await startCityCampaign(request, page);
  const fixture = await readFixture(request);
  fixture.world.knownNpcs.villageoise = 'city-streets';
  await writeFixture(request, fixture);
  await page.reload();
  const npc = page.locator('.ntr-card', { hasText: 'Villageoise' }).first();
  await npc.getByRole('button', { name: 'Attaquer', exact: true }).click();
  const arena = page.locator('.urban-combat');
  await expect(arena).toBeVisible();
  const read = async () => (await (await request.get(E2E_API + '/dungeons/demo')).json()).urbanBattle;
  await arena.getByRole('button', { name: 'Terminer le tour', exact: true }).click();
  await expect(arena.locator('.battle-turn-order')).toContainText('Tour 2');
  const before = await read();
  const spell = before.actions.find(a => a.payload?.spellId === 'blood.crimson-mark');
  expect(spell.enabled).toBe(true);
  await arena.getByRole('button', { name: /Magie \(/ }).click();
  const picker = arena.getByRole('combobox', { name: 'Cible autorisée' });
  const button = arena.getByRole('button', { name: /Marque écarlate/ });
  const ally = before.actions.find(a => a.payload?.effect === 'heal' && a.enabled);
  expect(ally).toBeDefined();
  await picker.selectOption(ally.payload.targetId);
  await expect(button).toBeHidden();
  await picker.selectOption('');
  await expect(button).toBeVisible();
  expect(await read()).toEqual(before);
  await picker.selectOption(spell.payload.targetId);
  const response = page.waitForResponse(r => r.url().endsWith('/actions/urban-action'));
  await button.click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(result.request().postDataJSON()).toEqual({ ...spell.payload, commandId: expect.any(String) });
  expect((await result.json()).combatResult.target).toBe(spell.payload.target);
});

test('Spank et Impulsion LUST en ville avant le premier raid', async ({ request, page }, info) => {
  await startCityCampaign(request, page);
  const fixture = await readFixture(request);
  fixture.world.knownNpcs.villageoise = 'city-streets';
  await writeFixture(request, fixture);
  await page.reload();
  await page.locator('.ntr-card', { hasText: 'Villageoise' }).first()
    .getByRole('button', { name: 'Attaquer', exact: true }).click();
  const arena = page.locator('.urban-combat');
  await expect(arena).toBeVisible();
  const before = (await (await request.get(E2E_API + '/dungeons/demo')).json()).urbanBattle;
  const spell = before.actions.find(a => a.payload?.spellId === 'spank');
  expect(spell).toMatchObject({ enabled: true, payload: { targetId: 'npc-villageoise', action: 'spell' } });
  await arena.getByRole('button', { name: /LUST \(/ }).click();
  await expect(arena.getByRole('button', { name: /Impulsion LUST/ })).toBeEnabled();
  const cast = arena.getByRole('button', { name: /Spank/ });
  await expect(cast).toBeEnabled();
  await page.screenshot({ path: info.outputPath('lust-urbain.png'), animations: 'disabled' });
  const response = page.waitForResponse(r => r.url().endsWith('/actions/urban-action'));
  await cast.click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(result.request().postDataJSON()).toEqual({ ...spell.payload, commandId: expect.any(String) });
  const outcome = await result.json();
  expect(outcome.combatResult.lustGained).toBeGreaterThan(0);
  expect(outcome.combatResult.target).toBe(spell.payload.target);
  await expect(page.locator('.action-scene')).toHaveAccessibleName('LUST · Spank');
  await page.locator('.action-scene').getByRole('button', { name: 'Continuer' }).click();
  await expect(arena.locator('.raid-meter-lust progress')).toHaveJSProperty('value', outcome.combatResult.lustGained);
});
