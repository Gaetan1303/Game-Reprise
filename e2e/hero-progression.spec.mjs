import { expect, test } from './fixtures.mjs';

const api = 'http://127.0.0.1:3001';
const dungeon = `${api}/dungeons/demo`;

test('Skills et Talents avec l’API de production et une sauvegarde isolée', async ({ request, page }, testInfo) => {
  expect((await request.get(`${api}/health`)).ok()).toBe(true);
  const post = async (path, data) => {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
  };
  const action = (id, data = {}) => post(`/dungeons/demo/actions/${id}`, data);
  const errors = [];
  const failedApi = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(dungeon) && !response.ok()) failedApi.push(`${response.status()} ${response.url()}`);
  });
  await post('/rooms/floor-1/actions/place-trap', { occupantId: 'snare' });
  await post('/rooms/floor-2/actions/place-monster', { occupantId: 'goblin-guard' });
  await action('start-game', { signatureId: 'blood.vital-trace' });
  await action('skip-tutorial');
  const saved = await (await request.get(`${dungeon}/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.player.level = 2;
  fixture.player.skillPoints = 2;
  await post('/dungeons/demo/save', { save: JSON.stringify(fixture) });
  await action('open-hero');

  await page.goto('/');
  await expect(page.getByRole('img', { name: /portrait/ }).first()).toHaveAttribute('src', '/images/descendant/heritage/blood.webp');
  const portraitResponse = await request.get(`${api}/images/descendant/heritage/blood.webp`);
  expect(portraitResponse.ok()).toBe(true);
  expect(portraitResponse.headers()['content-type']).toBe('image/webp');
  const skillsTab = page.getByRole('tab', { name: 'Skills' });
  const talentsTab = page.getByRole('tab', { name: 'Talents', exact: true });
  await skillsTab.focus();
  await skillsTab.press('Enter');
  const skills = page.getByRole('tabpanel', { name: 'Skills' });
  await expect(skills.getByRole('heading', { name: 'Skills' })).toBeVisible();
  await skills.getByRole('button', { name: 'Magie / Essence' }).click();
  await skills.getByLabel('Origine').selectOption({ label: 'Sanguinaire' });
  await skills.getByRole('searchbox').fill('transfert vital');
  await skills.getByRole('button', { name: /Transfert vital/ }).click();
  const skill = skills.getByRole('complementary', { name: 'Détails de la sélection' });
  await expect(skill.getByText('Coût de base · 1 mana')).toBeVisible();
  await expect(skill.getByText(/Recharge · 4 tours du héros/)).toBeVisible();
  await skill.getByRole('button', { name: 'Retirer de la préparation' }).click();
  await expect(skill.getByRole('button', { name: 'Préparer', exact: true })).toBeVisible();
  await expect(skills.getByRole('searchbox')).toHaveValue('transfert vital');
  await skill.getByRole('button', { name: 'Préparer', exact: true }).click();
  await expect(skill.getByRole('button', { name: 'Retirer de la préparation' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByText('Progression enregistrée.').last()).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('skills.png'), fullPage: true });

  await skillsTab.focus();
  await skillsTab.press('ArrowRight');
  await expect(talentsTab).toBeFocused();
  const talents = page.getByRole('tabpanel', { name: 'Talents', exact: true });
  await expect(talents.getByRole('region', { name: 'Graphe des talents défilable' })).toBeVisible();
  await expect(talents.locator('.talent-graph path').first()).toBeAttached();
  await talents.getByLabel('Présentation').selectOption('list');
  await talents.getByRole('searchbox').fill('Achats groupés');
  const talent = talents.getByRole('complementary', { name: 'Détails de la sélection' });
  await expect(talent.getByText('Effet non implémenté')).toBeVisible();
  await expect(talent.getByText(/Requis · .*planification/i)).toBeVisible();
  await expect(talent.getByRole('button', { name: /Apprendre/ })).toBeDisabled();

  await talents.getByRole('searchbox').fill('Logistique de fer');
  await expect(talent.getByRole('heading', { name: 'Logistique de fer' })).toBeVisible();
  await talent.getByRole('button', { name: 'Apprendre · 1 PG' }).dblclick();
  await expect(talent.getByText(/Rang 1\/3/)).toBeVisible();
  await expect(talents.getByText(/Niveau 2 · 1 PG/)).toBeVisible();
  await talent.getByRole('button', { name: 'Équiper', exact: true }).click();
  await expect(talent.getByRole('button', { name: 'Déséquiper' })).toBeVisible();
  await expect(talent.getByRole('heading', { name: 'Logistique de fer' })).toBeFocused();
  await action('open-hero');
  await talent.getByRole('button', { name: /Améliorer au rang 2/ }).click();
  await expect(page.getByText('Actualisez la fiche avant de confirmer.')).toBeVisible();
  await expect(talent.getByText(/Rang 1\/3/)).toBeVisible();

  await talents.getByLabel('État').selectOption('owned');
  await expect(talent.getByRole('heading', { name: 'Logistique de fer' })).toBeVisible();
  await talents.getByRole('searchbox').fill('');
  await talents.getByLabel('État').selectOption('all');
  await talents.getByLabel('Présentation').selectOption('graph');
  await expect(page.getByText('Actualisez la fiche avant de confirmer.')).toBeHidden({ timeout: 8000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('talents.png'), fullPage: true });
  await page.setViewportSize({ width: 430, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(talent.getByRole('heading', { name: 'Logistique de fer' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(430);
  await page.screenshot({ path: testInfo.outputPath('talents-mobile.png'), fullPage: true });

  const current = await (await request.get(`${dungeon}/save`)).json();
  await post('/dungeons/demo/save', { save: current.save });
  const reloaded = await action('open-hero');
  expect(reloaded.dungeon.hero.skillPoints).toBe(1);
  expect(reloaded.dungeon.hero.progression.entries.find(item => item.id === 'general.management.iron-logistics'))
    .toMatchObject({ rank: 1, active: true });
  expect(reloaded.dungeon.hero.soul.prepared).toContain('blood.vital-transfer');
  expect(errors).toEqual([]);
  expect(failedApi).toEqual([`400 ${dungeon}/actions/upgrade-skill`]);
});
