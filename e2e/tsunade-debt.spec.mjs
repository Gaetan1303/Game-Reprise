import { expect, test, startCampaign, E2E_API } from './fixtures.mjs';
import {
  action, readFixture, startCityCampaign, playToCasino, clickDialogue, waitQuestNode,
  closeDialogue, saveBrowser, loadBrowser, openTsunade, goToStreets, openMarraine,
  diceResult, playToChapterFive, writeFixture,
} from './tsunade-helpers.mjs';

const api = E2E_API;
const dungeon = `${api}/dungeons/demo`;

async function post(request, path, data) {
  const response = await request.post(`${api}${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

test('Tsunade est découverte en ville, le chapitre 1 se suspend et reprend dans le dialogue JRPG', async ({ request, page }) => {
  const action = (id, data = {}) => post(request, `/dungeons/demo/actions/${id}`, data);
  await startCampaign(action);

  // Place the freshly started campaign in the city for this focused UI test.
  // It does not add NPC discovery or quest flags: the server discovery sync does that.
  const saved = await (await request.get(`${dungeon}/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.activeView = 'town';
  fixture.activeTownLocationId = null;
  fixture.city.minuteOfDay = 600;
  fixture.world = {
    ...fixture.world,
    position: 'city',
    district: 'city-streets',
    service: null,
    visited: [...new Set([...(fixture.world?.visited ?? ['helliyard']), 'helliyard', 'city'])],
  };
  await post(request, '/dungeons/demo/save', { save: JSON.stringify(fixture) });
  await page.goto('/');

  const tavern = page.locator('.jrpg-service').filter({ has: page.getByRole('heading', { name: 'Taverne' }) });
  await tavern.getByRole('button', { name: /Entrer/ }).click();
  const panel = page.locator('.ntr-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.ntr-card', { hasText: 'Tsunade' })).toHaveCount(1);
  await expect(panel.locator('.ntr-card', { hasText: 'Kuroba Marraine' })).toHaveCount(0);
  const serviceNpc = page.locator('.ntr-card', { hasText: 'Tsunade' });
  await serviceNpc.getByRole('button', { name: 'Discuter', exact: true }).click();

  const overlay = page.locator('.dialogue-overlay');
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Lui demander ce qui se passe' }).click();
  await expect(overlay.locator('.dialogue-quest-chapter')).toContainText('Chapitre 1');
  await expect(overlay.locator('.dialogue-text')).toContainText('série de malchance');
  await expect(overlay.getByRole('button', { name: /500 or|choisir une voie|domination/i })).toHaveCount(0);

  await overlay.getByRole('button', { name: /Observer la table/ }).click();
  await expect(overlay.locator('.dialogue-quest-clues')).toContainText('Un détail étrange à la table');
  await overlay.getByRole('button', { name: 'Fermer la conversation' }).click();
  await expect(overlay).toHaveCount(0);

  await serviceNpc.getByRole('button', { name: 'Discuter', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: /Lui dire ce que tu as remarqué/ })).toBeVisible();
});

test('Parcours échec : abandon, sauvegarde, rechargement puis épilogue', async ({ request, page }) => {
  test.setTimeout(120_000);
  await startCityCampaign(request, page);
  const startedAt = Date.now();
  await playToCasino(request, page);
  await clickDialogue(page, 'S’asseoir à la table de vingt-et-un');
  await waitQuestNode(request, 'ch3.blackjack');
  const before = await readFixture(request);
  await clickDialogue(page, 'Abandonner la manche');
  await waitQuestNode(request, 'ch3.casino-result');
  const abandoned = await readFixture(request);
  expect(abandoned.tsunadeDebt.casinoRound.turn).toBe('abandoned');
  expect(abandoned.tsunadeDebt.casinoRound.result).toBe('loss');
  expect(abandoned.tsunadeDebt.decisions.casinoResult).toBe('abandoned');
  expect(abandoned.tsunadeDebt.tokens).toBe(before.tsunadeDebt.tokens);

  await closeDialogue(page);
  await saveBrowser(page);
  await loadBrowser(page);
  await openTsunade(page);
  await expect(page.locator('.dialogue-quest-chapter')).toContainText('Chapitre 3');
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: 'Abandonner la manche' })).toHaveCount(0);
  await clickDialogue(page, 'Copier les numéros du registre puis partir');
  await waitQuestNode(request, 'ch4.reveal');
  const resumed = await readFixture(request);
  expect(resumed.tsunadeDebt.decisions.casinoResult).toBe('abandoned');
  expect(resumed.tsunadeDebt.tokens).toBe(before.tsunadeDebt.tokens);

  await goToStreets(page, request);
  await openMarraine(page);
  await clickDialogue(page, 'Demander à lire le contrat d’âme');
  await waitQuestNode(request, 'ch4.negotiation');
  await clickDialogue(page, 'Faire vérifier les comptes par les Ombres');
  await waitQuestNode(request, 'ch5.confrontation');
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: /Prendre le contrôle économique/ })).toHaveCount(0);
  await clickDialogue(page, 'Soutenir Tsunade et négocier sa libération');
  await waitQuestNode(request, 'ch6.epilogue');
  const final = await readFixture(request);
  expect(final.tsunadeDebt.status).toBe('completed');
  expect(final.tsunadeDebt.route).toBe('love');
  console.log(JSON.stringify({ path: 'echec-abandon', wallClockMs: Date.now() - startedAt, gameMinutes: final.city.minuteOfDay - 600 }));
});

test('Parcours réussite : victoire aux dés, conditions du chapitre 5 et épilogue', async ({ request, page }) => {
  test.setTimeout(120_000);
  await startCityCampaign(request, page);
  const startedAt = Date.now();
  await playToCasino(request, page);
  await clickDialogue(page, 'Tenter le jeu des deux dés');
  await waitQuestNode(request, 'ch3.dice');
  const round = (await readFixture(request)).tsunadeDebt.casinoRound;
  const total = diceResult(round.seed);
  await clickDialogue(page, total % 2 === 0 ? 'Parier pair' : 'Parier impair');
  await waitQuestNode(request, 'ch3.casino-result');
  const won = await readFixture(request);
  expect(won.tsunadeDebt.decisions.casinoResult).toBe('win');
  expect(won.tsunadeDebt.tokens).toBe(12);

  await closeDialogue(page);
  await saveBrowser(page);
  await loadBrowser(page);
  await openTsunade(page);
  await clickDialogue(page, 'Demander une audience à Kuroba Marraine');
  await waitQuestNode(request, 'ch4.reveal');
  await goToStreets(page, request);
  await openMarraine(page);
  await clickDialogue(page, 'Demander à lire le contrat d’âme');
  await waitQuestNode(request, 'ch4.negotiation');
  await clickDialogue(page, 'Faire vérifier les comptes par les Ombres');
  await waitQuestNode(request, 'ch5.confrontation');
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: /Prendre le contrôle économique/ })).toBeVisible();
  await clickDialogue(page, 'Prendre le contrôle économique de la salle');
  await waitQuestNode(request, 'ch6.greed');
  await expect(page.locator('.dialogue-quest-secret')).toContainText('La voie du péché : avarice');
  await clickDialogue(page, 'Encaisser les contrats du casino');
  await waitQuestNode(request, 'ch6.greed-ledger');
  await clickDialogue(page, 'Lier les dettes du cartel au casino');
  await waitQuestNode(request, 'ch6.greed-crown');
  await clickDialogue(page, 'Couronner la voie de l’avarice');
  await waitQuestNode(request, 'ch6.epilogue');
  const final = await readFixture(request);
  expect(final.tsunadeDebt.status).toBe('completed');
  expect(final.tsunadeDebt.route).toBe('domination');
  expect(final.tsunadeDebt.decisions.secretQuest).toBe('completed');
  expect(final.storyFlags.SIN_QUEST_IV_GREED).toBe(true);
  console.log(JSON.stringify({ path: 'reussite-domination', wallClockMs: Date.now() - startedAt, gameMinutes: final.city.minuteOfDay - 600 }));
});

test('Parcours enquête : personnel, preuves et aucune mise', async ({ request, page }) => {
  test.setTimeout(120_000);
  await startCityCampaign(request, page);
  const startedAt = Date.now();
  await playToCasino(request, page);
  await clickDialogue(page, 'Parler au personnel de la salle');
  await waitQuestNode(request, 'ch3.staff');
  await clickDialogue(page, 'Échanger avec la serveuse et proposer une alliance');
  await waitQuestNode(request, 'ch3.casino-result');
  const staff = await readFixture(request);
  expect(staff.tsunadeDebt.tokens).toBe(10);
  expect(staff.tsunadeDebt.decisions.staffAlliance).toBe(true);

  await closeDialogue(page);
  await saveBrowser(page);
  await loadBrowser(page);
  await openTsunade(page);
  await clickDialogue(page, 'Interroger le personnel avant de décider');
  await waitQuestNode(request, 'ch3.staff');
  await clickDialogue(page, 'Suivre la serveuse jusqu’aux archives');
  await waitQuestNode(request, 'ch4.reveal');
  const investigated = await readFixture(request);
  expect(investigated.tsunadeDebt.tokens).toBe(10);
  expect(investigated.tsunadeDebt.decisions.casinoBypassed).toBe(true);

  await goToStreets(page, request);
  await openMarraine(page);
  await clickDialogue(page, 'Exiger le détail des cinq cents pièces');
  await waitQuestNode(request, 'ch4.negotiation');
  await expect.poll(async () => (await readFixture(request)).tsunadeDebt.clues).toContain('debt-ledger');
  await clickDialogue(page, 'Faire vérifier les comptes par les Ombres');
  await waitQuestNode(request, 'ch5.confrontation');
  await expect(page.locator('.dialogue-overlay').getByRole('button', { name: /Prendre le contrôle économique/ })).toHaveCount(0);
  await clickDialogue(page, 'Démanteler le cartel par les preuves réunies');
  await waitQuestNode(request, 'ch6.epilogue');
  const final = await readFixture(request);
  expect(final.tsunadeDebt.status).toBe('completed');
  expect(final.tsunadeDebt.route).toBe('neutral');
  expect(final.tsunadeDebt.neutralOutcome).toBe('dismantle');
  expect(final.tsunadeDebt.tokens).toBe(10);
  console.log(JSON.stringify({ path: 'enquete-sans-mise', wallClockMs: Date.now() - startedAt, gameMinutes: final.city.minuteOfDay - 600 }));
});

test('Une fuite du duel de Kuroba rouvre le dialogue de quête', async ({ request, page }) => {
  test.setTimeout(120_000);
  await startCityCampaign(request, page);
  await playToCasino(request, page);
  await clickDialogue(page, 'Chercher le registre des contrats');
  await waitQuestNode(request, 'ch4.reveal');
  await playToChapterFive(request, page);
  await clickDialogue(page, 'Affronter Kuroba dans le combat urbain');
  await expect(page.locator('.urban-combat')).toBeVisible();
  const fleeResponse = page.waitForResponse(item => item.url().includes('/actions/urban-action') && item.request().method() === 'POST');
  await page.getByRole('button', { name: 'Fuir', exact: true }).click();
  expect((await fleeResponse).ok()).toBe(true);
  await page.getByRole('button', { name: 'Retour au lieu', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
  await expect(page.locator('.dialogue-overlay')).toHaveAttribute('aria-label', 'Conversation — Kuroba Marraine');
  await expect(page.locator('.dialogue-quest-chapter')).toContainText('Chapitre 5');
});

test('Une victoire réelle rouvre l’épilogue de Tsunade après sauvegarde et reprise', async ({ request, page }, testInfo) => {
  test.setTimeout(120_000);
  await startCityCampaign(request, page);
  await playToCasino(request, page);
  await clickDialogue(page, 'Chercher le registre des contrats');
  await waitQuestNode(request, 'ch4.reveal');
  await playToChapterFive(request, page);
  await clickDialogue(page, 'Affronter Kuroba dans le combat urbain');
  await expect(page.locator('.urban-combat')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('urban-combat.png'), animations: 'disabled' });

  // Keep the real quest battle and real attack/resolution commands, but make
  // the victory deterministic so this focuses on the dialogue persistence path.
  const fixture = await readFixture(request);
  const urban = fixture.urbanBattle;
  const enemy = urban.battle.actors.find(actor => actor.id === 'npc-marraine');
  expect(enemy).toBeTruthy();
  enemy.hp = 1;
  const heroId = urban.battle.lord.id;
  urban.battle.activeActorId = heroId;
  urban.battle.turnIndex = urban.battle.turnOrder.indexOf(heroId);
  urban.battle.playerActionUsed = false;
  await writeFixture(request, fixture);
  const hit = await action(request, 'urban-action', {
    battleId: urban.id,
    round: urban.battle.round,
    turnIndex: urban.battle.turnIndex,
    action: 'simple-attack',
  });
  expect(hit).toBeTruthy();
  await page.reload();
  await expect(page.locator('.urban-combat')).toBeVisible();
  await expect(page.locator('.battle-outcome')).toContainText('victoire');
  await action(request, 'urban-resolve', { battleId: urban.id, revision: 1, choice: 'execute' });
  await page.reload();
  await expect(page.locator('.urban-combat')).toBeVisible();
  await expect.poll(async () => (await readFixture(request)).tsunadeDebt.nodeId).toBe('ch6.epilogue');

  await saveBrowser(page);
  await loadBrowser(page);
  await page.getByRole('button', { name: 'Retour au lieu', exact: true }).click();
  await expect(page.locator('.dialogue-overlay')).toBeVisible();
  await expect(page.locator('.dialogue-overlay .dialogue-text')).toContainText('taverne a retrouvé son bruit ordinaire');
  expect((await readFixture(request)).world.service).toBe('tavern');

  await saveBrowser(page);
  await loadBrowser(page);
  await openTsunade(page);
  await expect(page.locator('.dialogue-overlay .dialogue-text')).toContainText('taverne a retrouvé son bruit ordinaire');
  expect((await readFixture(request)).dialogue.targetNpcId).toBe('tsunade');
});
