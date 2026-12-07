import type { Language, TemplateId } from '@/types/campaign';
import type { Section, SectionType } from '@/types/design';
import { backgroundValid, colorValid, backgroundColors } from '@/lib/tokens/backgrounds';
import { sectionRenderers } from './renderers';
import { validRich, validRichFields } from '@/lib/rich-validation';
export type CropDimensions = { width: number; height: number };
export const legacyImageCrop = { heroImage: { width: 1200, height: 700 }, applicationImage: { width: 1200, height: 800 } };
const blockImageCrops: Partial<Record<SectionType, CropDimensions>> = {
  heroEditorial: legacyImageCrop.applicationImage,
  heroProduct: legacyImageCrop.applicationImage,
  banner: legacyImageCrop.applicationImage,
  singleImage: legacyImageCrop.applicationImage,
  product: { width: 800, height: 800 },
  twoProducts: { width: 800, height: 800 },
  gallery: { width: 700, height: 900 },
  imagePair: { width: 700, height: 900 },
};
export interface BlockField { key: string; label: string; kind: 'text' | 'textarea' | 'image' | 'url' | 'alt'; required?: boolean; optional?: boolean }
const title: BlockField = { key: 'title', label: 'Título do bloco', kind: 'text' };
const text: BlockField = { key: 'text', label: 'Texto do bloco', kind: 'textarea' };
const image: BlockField = { key: 'image', label: 'Imagem do bloco', kind: 'image', required: true };
const alt: BlockField = { key: 'alt', label: 'Descrição da imagem', kind: 'alt', required: true };
const label: BlockField = { key: 'label', label: 'Texto do botão', kind: 'text' };
const link: BlockField = { key: 'link', label: 'Link do botão', kind: 'url' };
const picture = [image, alt], copy = [title, text], button = [label, link];
const second = (fields: BlockField[]) => fields.map(f => ({ ...f, key: f.key + '2', label: f.label + ' 2' }));
const thirdPicture: BlockField[] = [{ ...image, key: 'image3', label: 'Imagem do bloco 3', optional: true }, { ...alt, key: 'alt3', label: 'Descrição da imagem 3', optional: true }];
export interface BlockDefinition { name: string; icon: 'image' | 'text' | 'layout'; fields: BlockField[]; crop: CropDimensions; editor: 'fields'; render: typeof sectionRenderers[SectionType]; compatibleTemplates: 'all' | TemplateId[]; defaults: () => Section['content']; validate: (value: unknown) => boolean }
function define(type: SectionType, name: string, fields: BlockField[], icon: BlockDefinition['icon'] = 'layout'): BlockDefinition {
  const placeholders: Record<Language, Record<string, string>> = {
    pt: { title: 'Título do bloco', text: 'Texto do bloco', label: 'Texto do botão' },
    en: { title: 'Block title', text: 'Block text', label: 'Button text' },
    es: { title: 'Título del bloque', text: 'Texto del bloque', label: 'Texto del botón' },
  };
  return { name, icon, fields, crop: blockImageCrops[type] ?? legacyImageCrop.heroImage, editor: 'fields', render: sectionRenderers[type], compatibleTemplates: 'all',
    defaults: () => Object.fromEntries((['pt', 'en', 'es'] as Language[]).map(lang => [lang, Object.fromEntries(fields.map(f => {
      if (f.kind !== 'text' && f.kind !== 'textarea') return [f.key, ''];
      const baseKey = f.key.replace(/2$/, '');
      const suffix = f.key.endsWith('2') ? ' 2' : '';
      return [f.key, `[${placeholders[lang][baseKey] ?? f.label}${suffix}]`];
    }))])) as Section['content'],
    validate: value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => fields.some(f => f.key === key)) && fields.every(f => {
      const fieldValue = (value as Record<string, unknown>)[f.key];
      return f.optional && fieldValue === undefined || typeof fieldValue === 'string' && fieldValue.length <= (f.kind === 'image' ? 2000000 : 20000);
    }),
  };
}
export const blockRegistry: Record<SectionType, BlockDefinition> = {
  headerText: define('headerText', 'Header', [title], 'text'),
  bodyText: define('bodyText', 'Corpo', [text], 'text'),
  shortText: define('shortText', 'Frase curta', [text], 'text'),
  heroEditorial: define('heroEditorial', 'Hero editorial', [...picture, ...copy], 'image'),
  heroProduct: define('heroProduct', 'Hero de produto', [...picture, ...copy, ...button], 'image'),
  imageText: define('imageText', 'Imagem + texto', [...picture, ...copy, ...button]),
  textImage: define('textImage', 'Texto + imagem', [...copy, ...picture, ...button]),
  centeredText: define('centeredText', 'Texto centralizado', copy, 'text'),
  product: define('product', 'Produto destaque', [...picture, ...copy, ...button]),
  twoProducts: define('twoProducts', 'Dois produtos', [...picture, ...copy, ...button, ...second([...picture, ...copy, ...button])]),
  singleImage: define('singleImage', 'Imagem', picture, 'image'),
  imagePair: define('imagePair', 'Duas imagens', [...picture, ...second(picture)], 'image'),
  gallery: define('gallery', 'Galeria', [...picture, ...second(picture), ...thirdPicture, text], 'image'),
  specifications: define('specifications', 'Informações técnicas', copy, 'text'),
  applications: define('applications', 'Lista de aplicações', copy, 'text'),
  quote: define('quote', 'Quote / destaque', copy, 'text'),
  cta: define('cta', 'CTA', [...copy, { ...label, required: true }, { ...link, required: true }]),
  button: define('button', 'Botão', [{ ...label, required: true }, { ...link, required: true }]),
  divider: define('divider', 'Divisor', []),
  spacer: define('spacer', 'Espaçador', []),
  banner: define('banner', 'Banner', [...picture, ...button], 'image'),
  complementaryFooter: define('complementaryFooter', 'Rodapé complementar', copy, 'text'),
};
export function createSection(type: SectionType): Section {
  return { id: crypto.randomUUID(), type, enabled: true, content: blockRegistry[type].defaults(), settings: { background: { kind: 'solid', color: backgroundColors.white }, textColor: backgroundColors.black, padding: 36, alignment: type === 'centeredText' ? 'center' : 'left', height: 32 } };
}
export function isSection(value: unknown): value is Section {
  if (!value || typeof value !== 'object') return false;
  const s = value as Section;
  const d = typeof s.type === 'string' && Object.hasOwn(blockRegistry, s.type) ? blockRegistry[s.type] : undefined;
  if (s.settings?.buttonRadius !== undefined && (!Number.isFinite(s.settings.buttonRadius) || s.settings.buttonRadius < 0 || s.settings.buttonRadius > 100)) return false;
  if (s.beforeTemplateRow !== undefined && !['heading', 'hero', 'body', 'application', 'specs', 'availability', 'article', 'event', 'project', 'cta'].includes(s.beforeTemplateRow)) return false;
  const templateFields = ['subject', 'preheader', 'kicker', 'headline', 'subheadline', 'body', 'cta', 'ctaUrl', 'heroImage', 'heroAlt', 'applicationImage', 'applicationAlt', 'materialName', 'features', 'applications', 'availability', 'articleTitle', 'articleText', 'articleUrl', 'eventTitle', 'eventText', 'projectTitle', 'projectText'];
  if (s.templateRow !== undefined && (!s.templateRow || !['institutional', 'product-architect', 'product-commercial', 'newsletter', 'notice'].includes(s.templateRow.template) || !['heading', 'hero', 'body', 'application', 'specs', 'availability', 'article', 'event', 'project', 'cta'].includes(s.templateRow.row) || !Array.isArray(s.templateRow.blocks) || s.templateRow.blocks.length > 10 || !s.templateRow.blocks.every(b => b && ['hero', 'body', 'application', 'specs', 'availability', 'article', 'event', 'project', 'cta'].includes(b.id) && typeof b.enabled === 'boolean'))) return false;
  if (!validRichFields(s.richFields, s.templateRow ? templateFields : d?.fields.filter(f => ['text', 'textarea'].includes(f.kind)).map(f => f.key) ?? [])) return false;
  if (s.richBody !== undefined && (!s.richBody || typeof s.richBody !== 'object' || !Object.entries(s.richBody).every(([lang, body]) => ['pt', 'en', 'es'].includes(lang) && validRich(body)))) return false;
  return !!d && typeof s.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(s.id) && typeof s.enabled === 'boolean' &&
    !!s.content && ['pt', 'en', 'es'].every(lang => s.templateRow ? !!s.content[lang as Language] && Object.keys(s.content[lang as Language]).every(key => templateFields.includes(key)) && templateFields.every(key => typeof s.content[lang as Language][key] === 'string' && s.content[lang as Language][key].length <= (key.endsWith('Image') ? 2000000 : 20000)) : d.validate(s.content[lang as Language])) &&
    !!s.settings && backgroundValid(s.settings.background) && colorValid(s.settings.textColor) &&
    ['left', 'center', 'right'].includes(s.settings.alignment) && Number.isInteger(s.settings.padding) && s.settings.padding >= 0 && s.settings.padding <= 80 &&
    Number.isInteger(s.settings.height) && s.settings.height >= 8 && s.settings.height <= 200;
}
export function sectionsValid(value: unknown): value is Section[] {
  return Array.isArray(value) && value.length <= 40 && value.every(isSection) && new Set(value.map(s => s.id)).size === value.length;
}
