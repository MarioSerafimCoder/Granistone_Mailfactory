import type { Campaign } from '@/types/campaign';
import type { Section } from '@/types/design';
import { emptyContent, plainText, richText } from '@/campaigns/model';

// Reuse the original template renderer with an independent editable snapshot.
export function templateCopyCampaign(base: Campaign, section: Section): Campaign {
  const snapshot = section.templateRow!;
  const content = Object.fromEntries((['pt', 'en', 'es'] as const).map(lang => [lang, {
    ...emptyContent(), ...section.content[lang], body: section.richFields?.[lang]?.body ?? richText(section.content[lang].body ?? ''),
  }] )) as Campaign['content'];
  return { ...base, template: snapshot.template, blocks: snapshot.blocks, alignment: section.settings.alignment,
    content, richFields: section.richFields, sections: undefined, templateLayout: undefined, removedTemplateRows: undefined };
}
export function updateTemplateCopy(section: Section, campaign: Campaign): Section {
  return { ...section, settings: { ...section.settings, alignment: campaign.alignment }, richFields: { ...campaign.richFields, ...Object.fromEntries((['pt', 'en', 'es'] as const).map(lang => [lang, { ...campaign.richFields?.[lang], body: campaign.content[lang].body }])) },
    content: Object.fromEntries((['pt', 'en', 'es'] as const).map(lang => [lang, { ...campaign.content[lang], body: plainText(campaign.content[lang].body) }])) as unknown as Section['content'] };
}
