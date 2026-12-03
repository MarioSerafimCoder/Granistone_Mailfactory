import type { Campaign, TemplateRowId } from '@/types/campaign';
import type { Section } from '@/types/design';

export const usesTemplateLayout = (campaign: Campaign) => !campaign.sections || campaign.templateLayout === true;

export function removeTemplateRow(campaign: Campaign, id: TemplateRowId): Partial<Campaign> {
  const removed = new Set(campaign.removedTemplateRows ?? []);
  removed.add(id);
  const blocks = new Set<string>([id]);
  if (campaign.template === 'product-commercial' && id === 'heading') ['hero', 'body', 'cta'].forEach(id => blocks.add(id));
  if (campaign.template === 'product-architect' && id === 'application') blocks.add('specs');
  const pairs = newsletterPairs(campaign);
  if (campaign.template === 'newsletter' && id === 'application' && pairs.article) blocks.add('article');
  if (campaign.template === 'newsletter' && id === 'event' && pairs.project) blocks.add('project');
  return { removedTemplateRows: [...removed], blocks: campaign.blocks.map(block => blocks.has(block.id) ? { ...block, enabled: false } : block) };
}

function templateRows(campaign: Campaign): TemplateRowId[] {
  switch (campaign.template) {
    case 'institutional':
      return ['hero', 'heading', 'body', 'cta'];
    case 'product-architect':
      return ['hero', 'heading', 'body', 'application', 'cta'];
    case 'product-commercial':
      return ['heading', 'specs', 'availability'];
    case 'notice':
      return ['heading', 'hero', 'body'];
    case 'newsletter':
      return ['heading', ...campaign.blocks.map(block => block.id)];
    default:
      return [];
  }
}

export function newsletterPairs(campaign: Campaign) {
  const enabled = campaign.blocks.filter(block => block.enabled).map(block => block.id);
  return {
    article: enabled.includes('application') && enabled[enabled.indexOf('application') + 1] === 'article',
    project: enabled.includes('event') && enabled[enabled.indexOf('event') + 1] === 'project',
  };
}

type CompositionRow = { id: TemplateRowId; section?: undefined } | { id: string; section: Section };

export function compositionRows(campaign: Campaign): CompositionRow[] {
  const rows: CompositionRow[] = [];
  const sections = campaign.sections ?? [];
  if (!usesTemplateLayout(campaign)) return sections.map(section => ({ id: section.id, section }));
  const template = templateRows(campaign);
  const pairs = campaign.template === 'newsletter' ? newsletterPairs(campaign) : undefined;
  const enabled = new Set<TemplateRowId>(campaign.blocks.filter(block => block.enabled).map(block => block.id));
  // Heading and the sections whose wrappers are always present in the template.
  enabled.add('heading');
  if (campaign.template === 'product-architect') enabled.add('application');
  if (campaign.template === 'notice') enabled.add('body');
  if (pairs?.article) enabled.delete('article');
  if (pairs?.project) enabled.delete('project');
  for (const id of campaign.removedTemplateRows ?? []) enabled.delete(id);
  const originals = template.filter(id => enabled.has(id));
  const anchor = (section: Section) => {
    const before = section.beforeTemplateRow;
    if (pairs?.article && before === 'article') return 'application';
    if (pairs?.project && before === 'project') return 'event';
    const index = before ? template.indexOf(before) : -1;
    return index < 0 ? undefined : template.slice(index).find(id => enabled.has(id));
  };
  const positions = new Map(sections.map(section => [section.id, anchor(section)]));
  for (const id of originals) {
    for (const section of sections.filter(section => positions.get(section.id) === id)) rows.push({ id: section.id, section });
    rows.push({ id });
  }
  for (const section of sections.filter(section => positions.get(section.id) === undefined)) rows.push({ id: section.id, section });
  return rows;
}

export function placeSection(campaign: Campaign, section: Section, index: number, moving = false): Section[] {
  const rows = compositionRows(campaign);
  if (moving) {
    const previous = rows.findIndex(row => row.section?.id === section.id);
    if (previous < 0) return campaign.sections ?? [];
    if (previous === index || previous + 1 === index) return campaign.sections ?? [];
    rows.splice(previous, 1);
    if (previous < index) index--;
  }
  const nextOriginal = rows.slice(index).find(row => !row.section);
  const placed = { ...section, beforeTemplateRow: nextOriginal?.id as TemplateRowId | undefined };
  rows.splice(index, 0, { id: placed.id, section: placed });
  return rows.flatMap(row => row.section ? [row.section] : []);
}
