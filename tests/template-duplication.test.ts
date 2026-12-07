import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign } from '../campaigns/model';
import { duplicateTemplateRow, duplicateSection } from '../blocks/model';
import { isSection } from '../blocks/registry';
import { compositionRows, placeSection } from '../templates/layout';
import { templateContent } from '../templates/starter';
import { templateCopyCampaign } from '../templates/row-copy';
import { renderEmail } from '../export/render';
import { defaultBrand } from '../data/brand';
import type { TemplateId } from '../types/campaign';

for (const template of ['newsletter', 'institutional', 'product-architect', 'product-commercial', 'notice'] as TemplateId[]) {
  test(`${template}: duplicate every original area with identical email HTML and independent content`, async () => {
    const campaign = createCampaign({ template, content: templateContent(template, 'Edição novembro') });
    for (const row of compositionRows(campaign)) {
      if (row.section) continue;
      const [copy] = duplicateTemplateRow(campaign, row.id);
      assert.equal(isSection(copy), true);
      assert.equal(copy.templateRow?.row, row.id);
      for (const language of ['pt', 'en', 'es'] as const) {
        const expected = await renderEmail(campaign, language, defaultBrand, false, row.id);
        assert.equal(await renderEmail(templateCopyCampaign(campaign, copy), language, defaultBrand, false, row.id), expected);
        const index = compositionRows(campaign).findIndex(item => item.id === row.id);
        const duplicated = { ...campaign, templateLayout: true as const, sections: placeSection(campaign, copy, index + 1) };
        const original = await renderEmail(campaign, language, defaultBrand);
        const rendered = await renderEmail(duplicated, language, defaultBrand);
        const wanted = expected ? original.replace(expected, expected + expected) : original;
        const difference = [...wanted].findIndex((char, i) => rendered[i] !== char);
        assert.equal(rendered === wanted, true, `${row.id}/${language} diff ${difference}: ${rendered.slice(difference, difference + 140)} vs ${wanted.slice(difference, difference + 140)}`);
      }
      const second = duplicateSection(copy);
      second.content.pt.headline = 'Independente';
      assert.notEqual(copy.content.pt.headline, second.content.pt.headline);
      assert.notEqual(campaign.content.pt.headline, second.content.pt.headline);
    }
  });
}


test('newsletter exports only editable article content without a generated title link', async () => {
  const campaign = createCampaign({ template: 'newsletter', content: templateContent('newsletter', 'Novembro') });
  campaign.content.pt.articleTitle = 'Encontros e conexões';
  campaign.content.pt.articleUrl = 'https://example.com/hidden-link';
  const html = await renderEmail(campaign, 'pt', defaultBrand);
  assert.ok(html.includes('Encontros e conexões'));
  assert.ok(!html.includes('https://example.com/hidden-link'));
  assert.ok(!html.includes('Encontros e conexões →'));
});
