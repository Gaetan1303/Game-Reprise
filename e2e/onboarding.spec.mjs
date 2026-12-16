import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from './fixtures.mjs';

test('onboarding : menu principal, réveil, double clic maîtrisé, identité', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('build/apps/web/index.html')).href);
  await expect(page.getByRole('heading', { name: 'Lancer Royaume Déchu' })).toBeVisible();
  await page.getByRole('link', { name: 'ouvrez le jeu' }).click();
  await expect(page.getByRole('heading', { name: /Royaume Déchu/i })).toBeVisible();

  const begin = page.getByRole('button', { name: /Commencer l’aventure/ });
  await expect(begin).toBeVisible();
  await begin.dblclick().catch(() => {});
  await expect(begin).toHaveCount(0);

  await expect(page.getByRole('heading', { name: /réveil des cendres/i })).toBeVisible();
  const awaken = page.getByRole('button', { name: /Reconstruire votre identité/ });
  await expect(awaken).toBeVisible({ timeout: 10_000 });
  await awaken.dblclick().catch(() => {});

  await expect(page.getByRole('heading', { name: /Reconstruire son identité/i })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel('Nom')).toBeVisible();
  await expect(page.locator('#hero-portrait')).toHaveCount(0);
  await expect(page.locator('.portrait-grid')).toHaveCount(0);
  await page.getByRole('button', { name: /Suivant/ }).click();
  const classes = page.getByRole('navigation', { name: 'Classes de personnage' });
  await expect(classes.getByRole('button')).toHaveCount(8);
  await classes.getByRole('button', { name: /Marionnettiste/ }).click();
  const artwork = page.getByRole('img', { name: 'Marionnettiste' });
  await expect(artwork).toHaveAttribute('src', '/images/descendant/heritage/mind.webp');
  await expect.poll(() => artwork.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Choisir cette origine' }).click();
  await expect(page.getByRole('heading', { name: 'Le Premier Éveil' })).toBeVisible();
});
