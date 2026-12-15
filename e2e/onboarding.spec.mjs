import { expect, test } from '@playwright/test';

test('onboarding : menu principal, réveil, double clic maîtrisé, identité', async ({ page }) => {
  await page.goto('/');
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
});
