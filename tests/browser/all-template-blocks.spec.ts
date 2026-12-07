import { test, expect, type Page } from '@playwright/test';
import { createCampaign } from '../../campaigns/model';
import { defaultBrand } from '../../data/brand';
import { templates } from '../../templates/registry';
import { templateContent } from '../../templates/starter';
import type { TemplateId } from '../../types/campaign';

async function openCampaign(page: Page, template: TemplateId) {
  const campaign = createCampaign({ template, title: `Blocos ${template}`, content: templateContent(template, `Blocos ${template}`) });
  await page.addInitScript(data => {
    if (!sessionStorage.getItem('all-blocks-seeded')) {
      localStorage.setItem('granistone-mail-studio:v2', JSON.stringify(data));
      sessionStorage.setItem('all-blocks-seeded', '1');
    }
  }, { version: 2, campaigns: [campaign], brand: defaultBrand });
  await page.goto('/');
  await page.getByRole('button', { name: campaign.title, exact: true }).click();
  return campaign;
}

test('remove original template blocks, undo and persist removal', async ({ page }) => {
  await openCampaign(page, 'institutional');
  const heading = page.locator('[data-canvas-row="template:heading"]');
  await heading.hover();
  await heading.getByRole('button', { name: 'Excluir Título e abertura', exact: true }).click();
  await expect(heading).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer remoção', exact: true }).click();
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Abrir estrutura', exact: true }).click();
  await page.locator('.canvas-structure').getByRole('button', { name: 'Excluir Título e abertura', exact: true }).click();
  await expect(heading).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Blocos institutional', exact: true }).click();
  await expect(heading).toHaveCount(0);
  await expect(page.locator('[data-canvas-row="template:body"]')).toBeVisible();
});

test('button radius is editable in the style inspector and persists', async ({ page }) => {
  await openCampaign(page, 'institutional');
  await page.getByRole('button', { name: 'Abrir biblioteca', exact: true }).click();
  await page.locator('.canvas-library').getByRole('button', { name: 'Botão', exact: true }).click();
  const button = page.locator('.canvas-block').getByRole('textbox', { name: 'Texto do botão', exact: true });
  await button.click();
  await expect(page.getByRole('complementary', { name: 'Propriedades do elemento' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Estilo', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Radius do botão', { exact: true }).fill('24');
  await expect(page.locator('.canvas-block .canvas-button')).toHaveCSS('border-radius', '24px');
  await page.reload();
  await page.getByRole('button', { name: 'Blocos institutional', exact: true }).click();
  await expect(page.locator('.canvas-block .canvas-button')).toHaveCSS('border-radius', '24px');
});

for (const template of templates) {
  test(`${template.id}: add, edit, export, undo and persist blocks without manual conversion`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const campaign = await openCampaign(page, template.id);
    const count = campaign.sections?.length ?? 0;
    const originalTitle = page.locator('.visual-email').getByRole('textbox', { name: 'Título', exact: true });
    if (!campaign.sections) await originalTitle.fill('Abertura editada da campanha');
    if (template.id === 'product-architect') {
      await page.getByRole('button', { name: 'Inserir bloco na posição 2', exact: true }).click();
    } else {
      await page.getByRole('button', { name: 'Abrir biblioteca', exact: true }).click();
    }
    await page.locator('.canvas-library').getByRole('button', { name: 'Texto centralizado', exact: true }).click();
    const blocks = page.locator('[data-canvas-block]');
    await expect(blocks).toHaveCount(count + 1);
    if (template.id === 'product-architect') {
      await expect(blocks.first()).toHaveAttribute('aria-label', 'Bloco 2: Texto centralizado');
      await expect(page.locator('[data-canvas-row="template:application"] .canvas-columns')).toBeVisible();
    }
    if (!campaign.sections) await expect(originalTitle).toHaveText('Abertura editada da campanha');
    await page.getByRole('button', { name: '↶ Desfazer', exact: true }).click();
    await expect(blocks).toHaveCount(campaign.sections?.length ?? 0);
    await page.getByRole('button', { name: '↷ Refazer', exact: true }).click();
    await expect(blocks).toHaveCount(count + 1);
    await blocks.last().getByRole('button', { name: 'Editar bloco', exact: true }).click();
    const inspector = page.getByRole('complementary', { name: 'Propriedades do elemento' });
    await inspector.getByLabel('Título do bloco', { exact: true }).fill('Bloco adicional revisado');
    await inspector.getByLabel('Texto do bloco', { exact: true }).fill('Texto preservado ao recarregar.');
    await page.getByRole('button', { name: 'Visualizar final', exact: true }).click();
    await expect(page.frameLocator('.preview-stage iframe').getByRole('heading', { name: 'Bloco adicional revisado' })).toBeVisible();
    if (!campaign.sections) await expect(page.frameLocator('.preview-stage iframe').locator('h1')).toHaveText('Abertura editada da campanha');
    await page.reload();
    await page.getByRole('button', { name: campaign.title, exact: true }).click();
    await expect(blocks).toHaveCount(count + 1);
    await expect(blocks.last().getByRole('textbox', { name: 'Título do bloco', exact: true })).toHaveText('Bloco adicional revisado');
    await expect(blocks.last().getByRole('textbox', { name: 'Texto do bloco', exact: true })).toHaveText('Texto preservado ao recarregar.');
    if (!campaign.sections) await expect(originalTitle).toHaveText('Abertura editada da campanha');
    expect(errors).toEqual([]);
  });
}

test('planning edits keep the chosen template and the template library applies the selected layout', async ({ page }) => {
  await openCampaign(page, 'promo-impact');
  const first = page.locator('[data-canvas-block]').first();
  const id = await first.getAttribute('data-canvas-block');
  await first.getByRole('textbox', { name: 'Título do bloco', exact: true }).fill('Conteúdo protegido');
  await page.locator('.editor-secondary summary').click();
  await page.getByRole('button', { name: 'Configurações avançadas', exact: true }).click();
  await page.getByRole('button', { name: 'Planejamento', exact: true }).click();
  await page.getByLabel('Público', { exact: true }).fill('Arquitetos e designers');
  await page.getByLabel('Tipo de conteúdo', { exact: true }).selectOption('Produto');
  await page.getByRole('button', { name: 'Estrutura', exact: true }).click();
  await expect(page.getByLabel('Template', { exact: true })).toHaveValue('promo-impact');
  await page.getByRole('button', { name: 'Editar no canvas', exact: true }).click();
  await expect(first).toHaveAttribute('data-canvas-block', id!);
  await expect(first.getByRole('textbox', { name: 'Título do bloco', exact: true })).toHaveText('Conteúdo protegido');
  await page.getByRole('button', { name: 'Abrir templates', exact: true }).click();
  await page.locator('.canvas-library').getByRole('button', { name: 'Notice', exact: true }).click();
  await expect(page.locator('.canvas-legacy.template-notice')).toHaveCount(0);
  await page.getByRole('dialog', { name: 'Prévia do template' }).getByRole('button', { name: 'Aplicar template' }).click();
  await expect(page.locator('.canvas-legacy.template-notice')).toBeVisible();
  await page.getByRole('button', { name: '↶ Desfazer', exact: true }).click();
  await expect(first.getByRole('textbox', { name: 'Título do bloco', exact: true })).toHaveText('Conteúdo protegido');
});

test('advanced Structure adds a block while the edited original layout remains intact', async ({ page }) => {
  await openCampaign(page, 'institutional');
  await page.locator('.editor-secondary summary').click();
  await page.getByRole('button', { name: 'Configurações avançadas', exact: true }).click();
  await page.getByRole('button', { name: 'Estrutura', exact: true }).click();
  await page.getByRole('button', { name: 'Editar conteúdo original' }).click();
  await page.getByLabel('Headline', { exact: true }).fill('Título original revisado');
  const preview = page.frameLocator('.preview-stage iframe');
  await expect(preview.locator('h1')).toHaveText('Título original revisado');
  await page.getByRole('button', { name: 'Estrutura', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar bloco', exact: true }).click();
  await page.getByRole('dialog', { name: 'Adicionar bloco' }).getByRole('button', { name: 'Divisor', exact: true }).click();
  await expect(page.locator('.section-card')).toHaveCount(1);
  await expect(preview.locator('h1')).toHaveText('Título original revisado');
});


test('newsletter duplicates a paired area with its layout intact and independent editable text', async ({ page }) => {
  await openCampaign(page, 'newsletter');
  const original = page.locator('[data-canvas-row="template:event"]');
  const columns = original.locator('.canvas-columns');
  await expect(columns).toBeVisible();
  const before = await original.locator('.canvas-legacy-row').boundingBox();
  const originalText = await original.getByRole('textbox', { name: 'Título do evento', exact: true }).innerText();
  await original.hover();
  await original.getByRole('button', { name: /^Duplicar / }).click();
  const copy = page.locator('[data-canvas-block]').last();
  await expect(copy.locator('.canvas-columns')).toBeVisible();
  await expect(copy.getByRole('textbox', { name: 'Título do evento', exact: true })).toHaveText(originalText);
  const after = await copy.locator('.canvas-legacy-row').boundingBox();
  expect(after!.width).toBe(before!.width);
  expect(after!.height).toBe(before!.height);
  await copy.getByRole('textbox', { name: 'Título do evento', exact: true }).fill('Agenda da cópia');
  await expect(original.getByRole('textbox', { name: 'Título do evento', exact: true })).toHaveText(originalText);
  await page.reload();
  await page.getByRole('button', { name: 'Blocos newsletter', exact: true }).click();
  await expect(copy.locator('.canvas-columns')).toBeVisible();
  await expect(copy.getByRole('textbox', { name: 'Título do evento', exact: true })).toHaveText('Agenda da cópia');
  await copy.hover();
  await copy.getByRole('button', { name: 'Duplicar bloco', exact: true }).click();
  await expect(page.locator('[data-canvas-block] .canvas-columns')).toHaveCount(2);
  await page.getByRole('button', { name: '↶ Desfazer', exact: true }).click();
  await expect(page.locator('[data-canvas-block] .canvas-columns')).toHaveCount(1);
});
