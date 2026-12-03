import test from 'node:test';
import assert from 'node:assert/strict';
import { changeTemplate, createCampaign, richText } from '../campaigns/model';
import { blueprintFromCampaign, campaignFromBlueprint, convertSections, moveSectionTo } from '../blocks/model';
import { createSection, sectionsValid } from '../blocks/registry';
import { renderSection } from '../blocks/renderers';
import { defaultBrand } from '../data/brand';
import { designChecks } from '../export/design-checks';
import { renderEmail } from '../export/render';
import { renderRichBody } from '../export/rich-body';
import { sanitizeRichText } from '../lib/safety';
import { decodeBackup, isCampaign } from '../lib/storage';
import { defaultDesign } from '../lib/tokens/backgrounds';
import { createTemplateSections, modernTemplateIds } from '../templates/blueprints';
import { templatePalettes } from '../templates/palettes';
import { compositionRows, placeSection, removeTemplateRow } from '../templates/layout';
import { templates } from '../templates/registry';
import { templateContent } from '../templates/starter';
import type { RichNode } from '../types/campaign';

test('original template rows can be removed without converting layouts and survive backup', async () => {
  for (const template of templates.filter(t => t.visualCategory === 'essential')) {
    let campaign = createCampaign({ template: template.id, content: templateContent(template.id, 'Teste') });
    const source = structuredClone(campaign.content);
    for (const row of compositionRows(campaign)) {
      if (!row.section) campaign = { ...campaign, ...removeTemplateRow(campaign, row.id) };
    }
    assert.equal(compositionRows(campaign).length, 0, template.id);
    assert.deepEqual(campaign.content, source);
    const restored = decodeBackup(JSON.stringify({ version: 2, campaigns: [campaign], brand: defaultBrand })).campaigns[0];
    assert.equal(compositionRows(restored).length, 0);
    const html = await renderEmail(restored, 'pt', defaultBrand);
    assert.ok(!html.includes('<h1'), template.id);
    assert.ok(!html.includes(source.pt.headline), template.id);
  }
});

test('nine registered templates include four distinct, editable section palettes', () => {
  assert.equal(templates.length, 9);
  assert.equal(new Set(modernTemplateIds.map(id => templatePalettes[id].primary)).size, 4);
  for (const id of modernTemplateIds) {
    const campaign = createCampaign({ template: id, content: templateContent(id, id) });
    assert.equal(campaign.campaignType, templates.find(template => template.id === id)?.campaignType);
    assert.ok(campaign.sections && campaign.sections.length >= 8);
    assert.ok(isCampaign(campaign));
    assert.equal(designChecks(campaign, 'pt').filter(check => check.message.includes('contraste potencialmente baixo')).length, 0, id);
    const original = templatePalettes[id].primary;
    campaign.sections[0].settings.background = { kind: 'solid', color: '#FFFFFF' };
    assert.equal(templatePalettes[id].primary, original);
    assert.notDeepEqual(campaign.sections, createTemplateSections(id));
    const restored = decodeBackup(JSON.stringify({ version: 2, campaigns: [campaign], brand: defaultBrand }));
    assert.deepEqual(restored.campaigns[0].sections, campaign.sections);
  }
});

test('new templates render real email HTML, editor-only section targets and the saved section order', async () => {
  for (const id of modernTemplateIds) {
    const campaign = createCampaign({ template: id, content: templateContent(id, id) });
    const initial = await renderEmail(campaign, 'pt', defaultBrand);
    const editor = await renderEmail(campaign, 'pt', defaultBrand, true);
    assert.match(initial, /class="email-container"/);
    assert.match(initial, /width="600"/);
    assert.doesNotMatch(initial, /data-section-id|Adicione uma fotografia do material|<script/i);
    assert.match(editor, /data-section-id=/);
    assert.match(editor, /Adicione uma fotografia do material/);
    const moved = moveSectionTo(campaign.sections!, 2, 0);
    assert.equal(moved[0].id, campaign.sections![2].id);
    const reordered = await renderEmail({ ...campaign, sections: moved }, 'pt', defaultBrand);
    assert.ok(reordered.indexOf(moved[0].content.pt.title) < reordered.indexOf(moved[1].content.pt.title));
  }
});

test('right alignment survives backup and reaches cells, images, buttons and rich paragraphs', async () => {
  const campaign = createCampaign({ template: 'catalog-color', content: templateContent('catalog-color', 'Amazonita') });
  const section = campaign.sections![0];
  section.settings.alignment = 'right';
  section.content.pt.image = 'https://example.com/stone.jpg';
  campaign.alignment = 'right';
  const restored = decodeBackup(JSON.stringify({ version: 2, campaigns: [campaign], brand: defaultBrand })).campaigns[0];
  assert.equal(restored.sections![0].settings.alignment, 'right');
  const html = await renderEmail(restored, 'pt', defaultBrand);
  assert.match(html, /<td align="right" style="padding:/);
  assert.match(html, /<table role="presentation" width="100%" align="right"/);
  assert.match(html, /<table role="presentation" align="right"/);
  for (const alignment of ['center', 'right'] as const) {
    const rich: RichNode = { type: 'doc', content: [{ type: 'paragraph', attrs: { textAlign: alignment }, content: [{ type: 'text', text: 'Texto alinhado' }] }] };
    assert.deepEqual(sanitizeRichText(rich).content?.[0].attrs, { textAlign: alignment });
    assert.match(await renderRichBody(rich), new RegExp(`text-align:${alignment}`));
  }
  const invalid: RichNode = { type: 'paragraph', attrs: { textAlign: 'justify' }, content: [] };
  assert.equal(sanitizeRichText(invalid).attrs, undefined);
});

test('the five original templates still use their legacy layouts', async () => {
  for (const template of templates.filter(template => template.visualCategory === 'essential')) {
    const campaign = createCampaign({ template: template.id, content: templateContent(template.id, template.name) });
    assert.equal(campaign.sections, undefined);
    assert.ok(isCampaign(campaign));
    assert.doesNotMatch(await renderEmail(campaign, 'pt', defaultBrand), /data-section-id/);
  }
});

test('inserting within an original template preserves every existing HTML row and the saved position', async () => {
  for (const template of templates.filter(template => template.visualCategory === 'essential')) {
    const campaign = createCampaign({ template: template.id, alignment: 'right', content: templateContent(template.id, template.name) });
    campaign.content.pt.heroImage = 'https://example.com/cover.jpg';
    campaign.content.pt.applicationImage = 'https://example.com/detail.jpg';
    campaign.content.pt.headline = 'Título revisado';
    campaign.richFields = { pt: { headline: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Título revisado', marks: [{ type: 'bold' }] }] }] } } };
    campaign.design = defaultDesign();
    campaign.design.content = { kind: 'solid', color: '#F0E5D5' };
    const before = await renderEmail(campaign, 'pt', defaultBrand);
    const block = createSection('centeredText');
    const sections = placeSection(campaign, block, 1);
    const edited = decodeBackup(JSON.stringify({ version: 2, campaigns: [{ ...campaign, templateLayout: true, sections }], brand: defaultBrand })).campaigns[0];
    assert.equal(compositionRows(edited)[1].section?.id, block.id, template.id);
    const added = await renderSection(block, 'pt');
    const after = await renderEmail(edited, 'pt', defaultBrand);
    assert.match(after, /<strong>Título revisado<\/strong>/);
    assert.ok(after.includes(added), template.id);
    assert.equal(after.replace(added, ''), before, template.id);
    const fromTemplate = campaignFromBlueprint(blueprintFromCampaign(edited), 'Nova campanha');
    assert.equal(compositionRows(fromTemplate)[1].section?.type, block.type, template.id);
    assert.equal(changeTemplate(edited, 'promo-impact').templateLayout, undefined);
  }
});

test('every template supports editable blocks while preserving localized content and undo source', async () => {
  for (const template of templates) {
    const campaign = createCampaign({ template: template.id, alignment: 'right', content: templateContent(template.id, template.name) });
    campaign.content.en.headline = 'English heading';
    campaign.content.es.body = richText('Contenido español');
    const original = structuredClone(campaign);
    const sections = convertSections(campaign);
    const added = createSection('centeredText'); added.content.pt.title = 'Novo bloco editado';
    const edited = { ...campaign, sections: [...sections, added] };
    assert.ok(sectionsValid(edited.sections));
    assert.deepEqual(campaign, original);
    assert.match(await renderEmail(edited, 'pt', defaultBrand), /Novo bloco editado/);
    if (!campaign.sections) {
      assert.equal(sections[0].content.en.title, 'English heading');
      assert.ok(sections.every(s => s.settings.alignment === 'right'));
      assert.ok(sections.some(s => s.richBody?.es && s.content.es.text === 'Contenido español'));
    }
  }
});

test('template switching replaces the active layout and selecting the current template retains edits', () => {
  const campaign = createCampaign({ template: 'promo-impact' });
  campaign.sections![0].content.pt.title = 'Edited';
  assert.strictEqual(changeTemplate(campaign, campaign.template), campaign);
  const legacy = changeTemplate(campaign, 'notice');
  assert.equal(legacy.sections, undefined);
  assert.equal(legacy.design, undefined);
  assert.deepEqual(legacy.blocks.map(b => b.id), ['hero', 'body']);
  const modern = changeTemplate(legacy, 'catalog-color');
  assert.equal(modern.sections!.length, 8);
  assert.ok(isCampaign(modern));
  assert.equal(campaign.sections![0].content.pt.title, 'Edited');
});
