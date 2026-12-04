import { expect, test } from '@playwright/test';
import { createCampaign } from '../../campaigns/model';
import { defaultBrand } from '../../data/brand';

test('a saved campaign keeps its fixed logo when the original image request fails', async ({ page }) => {
  await page.route('**/brand/granistone-logo.png', route => route.abort());
  const campaign = createCampaign({ title: 'Campanha com logo fixa' });
  await page.addInitScript(data => {
    localStorage.setItem('granistone-mail-studio:v2', JSON.stringify(data));
  }, { version: 2, campaigns: [campaign], brand: defaultBrand });

  await page.goto('/');
  await page.getByRole('button', { name: campaign.title, exact: true }).click();

  const canvasLogo = page.locator('table[aria-label="Cabeçalho fixo"] img');
  await expect(canvasLogo).toHaveAttribute('src', /\/_next\/static\/media\/granistone-logo\./);
  await expect.poll(() => canvasLogo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Visualizar final', exact: true }).click();
  const previewLogo = page.frameLocator('.preview-stage iframe').locator('img.email-brand-logo');
  await expect(previewLogo).toHaveAttribute('src', /\/_next\/static\/media\/granistone-logo\./);
  await expect.poll(() => previewLogo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});
