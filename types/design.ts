import type { Campaign, ContentAlignment, Language, TemplateId, TemplateRowId } from './campaign';
export type Background = { kind: 'none' } | { kind: 'solid'; color: string } | { kind: 'gradient'; start: string; end: string; direction: 'vertical' | 'horizontal' | 'diagonal'; fallback: string } | { kind: 'image'; image: string; size: 'cover' | 'contain' | 'original'; position: 'center' | 'top' | 'bottom'; align?: 'left' | 'center' | 'right'; repeat?: 'repeat' | 'no-repeat'; fallback: string; overlay: number } | { kind: 'preset'; preset: string };
export type SectionType = 'headerText' | 'bodyText' | 'shortText' | 'heroEditorial' | 'heroProduct' | 'imageText' | 'textImage' | 'centeredText' | 'product' | 'twoProducts' | 'singleImage' | 'imagePair' | 'gallery' | 'specifications' | 'applications' | 'quote' | 'cta' | 'button' | 'divider' | 'spacer' | 'banner' | 'complementaryFooter';
export interface Section {
  templateRow?: { template: TemplateId; row: TemplateRowId; blocks: Campaign["blocks"] };
  beforeTemplateRow?: TemplateRowId;
  richFields?: import('@/lib/canvas-model').RichFields;
  richBody?: Partial<Record<Language, import('./campaign').RichNode>>;
  id: string; type: SectionType; enabled: boolean;
  content: Record<Language, Record<string, string>>;
  settings: { buttonRadius?: number; background: Background; textColor: string; padding: number; alignment: ContentAlignment; height: number };
}
export interface CampaignDesign { email: Background; content: Background; textColor: string }
export interface Blueprint { template: TemplateId; templateBlocks?: Campaign['blocks']; sections: Section[]; design: CampaignDesign; alignment: Campaign['alignment']; language: Campaign['language'] }
export type SavedDesign = { id: string; name: string; description: string; category: string; revision: number; createdAt: string; createdBy: string; updatedAt: string; updatedBy: string } & ({ kind: 'block'; payload: Section } | { kind: 'template'; payload: Blueprint });
export type DesignInput = Pick<SavedDesign, 'id' | 'name' | 'description' | 'category' | 'revision'> & ({ kind: 'block'; payload: Section } | { kind: 'template'; payload: Blueprint });
