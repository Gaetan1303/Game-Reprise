import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('le roster et la composition utilisent la même disponibilité', async ({ page }) => {
  await page.route('http://game.test/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({ contentType: 'text/html', body: `
        <body><script type="module">
          import { renderMissions } from '/src/pages/missions.js';
          import { createResidentsView } from '/src/pages/residents.js';
          const names = [['a', 'Alix'], ['b', 'Basile'], ['c', 'Camille']];
          const residents = names.map(([characterId, name]) => ({
            characterId, name, status: 'resident', actions: [],
          }));
          const dungeon = { gold: '20', version: 5, missions: {
            activeCount: 1, agents: names.slice(0, 2).map(([id, name]) => ({ id, name })),
            catalogue: [{ kind: 'gather', cost: 5, reward: 15, minutes: 240, success: 75, event: 20,
              loot: { materials: 1, manaPhials: 0 } }],
            missions: [{ id: 'm1', kind: 'gather', agentId: 'c', agentIds: ['c'], agentNames: ['Camille'], dueAt: 720 }],
          }};
          const roster = createResidentsView({
            renderRaiderProfileSheet: r => Object.assign(document.createElement('h3'), { textContent: r.name }),
          });
          document.body.append(roster.renderSlaves(residents, dungeon.missions),
            renderMissions(dungeon, action => { window.submitted = action; }));
        </script></body>` });
    }
    if (!pathname.startsWith('/src/') || !pathname.endsWith('.js')) return route.abort();
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(`apps/web${pathname}`) });
  });
  await page.goto('http://game.test/');
  const roster = page.getByRole('heading', { name: 'Character Roster' }).locator('xpath=ancestor::section');
  await roster.getByRole('combobox').selectOption('expedition');
  await expect(roster.getByRole('heading', { name: 'Camille' })).toBeVisible();
  await expect(roster.getByRole('heading', { name: 'Alix' })).toHaveCount(0);
  await roster.getByRole('combobox').selectOption('available');
  await expect(roster.getByRole('heading', { name: 'Alix' })).toBeVisible();
  await expect(roster.getByRole('heading', { name: 'Camille' })).toHaveCount(0);
  const start = page.getByRole('button', { name: 'Envoyer en mission' });
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Composer l’équipe' }).click();
  const picker = page.getByRole('dialog', { name: 'Composer l’équipe' });
  await expect(picker.getByRole('checkbox', { name: 'Camille' })).toHaveCount(0);
  await picker.getByRole('checkbox', { name: 'Alix' }).check();
  await picker.getByRole('checkbox', { name: 'Basile' }).check();
  await picker.getByRole('button', { name: 'Fermer' }).click();
  await start.click();
  await expect.poll(() => page.evaluate(() => window.submitted)).toEqual({
    id: 'mission-start', payload: { agentIds: ['a', 'b'], kind: 'gather', version: 5 },
  });
});
