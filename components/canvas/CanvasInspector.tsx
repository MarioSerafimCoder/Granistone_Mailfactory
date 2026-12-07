'use client';
import type { BrandSettings, Campaign, Language } from '@/types/campaign';
import type { Section } from '@/types/design';
import { blockRegistry, legacyImageCrop } from '@/blocks/registry';
import { defaultDesign } from '@/lib/tokens/backgrounds';
import { usesTemplateLayout } from '@/templates/layout';
import { applyTextMark, fieldDocument, mixedTextMark, textMarkValue, updateLegacyText, updateSectionText } from '@/lib/canvas-model';
import { emailFontFamilies } from '@/lib/safety';
import type { SaveState } from '@/lib/use-studio';
import { X } from 'lucide-react';
import { templateCopyCampaign, updateTemplateCopy } from '@/templates/row-copy';
import AlignmentControl from '../AlignmentControl';
import BackgroundEditor, { ColorField } from '../BackgroundEditor';
import ImagePicker from '../ImagePicker';
import SectionFields from '../SectionFields';
import { Field } from '../ui';
import type { CanvasSelection } from './CanvasContent';

export type InspectorTab = 'content' | 'style' | 'advanced';
const fontSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72];
const lineHeights = Array.from({ length: 16 }, (_, index) => (index + 10) / 10);
const selectValue = (value: unknown) => value === mixedTextMark ? 'mixed' : String(value ?? '');

export default function CanvasInspector({
  campaign, brand, language, readOnly, saveState, selected, section,
  tab: inspectorTab, onTab: setInspectorTab, onClose, onChange, changeSection, onImageChange, onImageAltChange, onAdvanced,
}: {
  campaign: Campaign; brand: BrandSettings; language: Language; readOnly: boolean; saveState: SaveState;
  selected?: CanvasSelection; section?: Section; tab: InspectorTab; onTab: (tab: InspectorTab) => void;
  onClose: () => void; onChange: (patch: Partial<Campaign>) => void; changeSection: (section: Section) => void;
  onImageChange: (value: string, alt?: string) => void; onImageAltChange: (value: string) => void; onAdvanced: () => void;
}) {
  if (section?.templateRow) {
    const snapshot = templateCopyCampaign(campaign, section);
    return <CanvasInspector campaign={snapshot} brand={brand} language={language} readOnly={readOnly} saveState={saveState}
      selected={selected ? { ...selected, id: 'legacy' } : undefined} tab={inspectorTab} onTab={setInspectorTab} onClose={onClose}
      onChange={patch => changeSection(updateTemplateCopy(section, { ...snapshot, ...patch }))} changeSection={changeSection}
      onImageChange={onImageChange} onImageAltChange={onImageAltChange} onAdvanced={onAdvanced} />;
  }
  const design = campaign.design ?? defaultDesign();
  const legacy = usesTemplateLayout(campaign);
  const settings = (patch: Partial<Section['settings']>) => { if (section) changeSection({ ...section, settings: { ...section.settings, ...patch } }); };
  const imageKey = selected?.kind === 'image' ? selected.field : undefined;
  const imageAlt = imageKey === 'image2' ? 'alt2' : imageKey === 'image3' ? 'alt3' : imageKey === 'applicationImage' ? 'applicationAlt' : imageKey === 'heroImage' ? 'heroAlt' : 'alt';
  const imageContent = section?.content[language] ?? campaign.content[language] as unknown as Record<string, string>;
  const imageCrop = section ? blockRegistry[section.type].crop : imageKey === 'heroImage' ? legacyImageCrop.heroImage : legacyImageCrop.applicationImage;
  const selectedText = selected?.kind === 'text' && selected.field ? section
    ? (selected.field === 'text' && section.richBody?.[language]) || fieldDocument(section.content[language][selected.field] ?? '', section.richFields?.[language]?.[selected.field])
    : selected.id === 'legacy' ? selected.field === 'body' ? campaign.content[language].body : fieldDocument(String(campaign.content[language][selected.field as keyof typeof campaign.content.pt] ?? ''), campaign.richFields?.[language]?.[selected.field]) : undefined : undefined;
  const formatSelectedText = (type: 'fontSize' | 'fontFamily' | 'lineHeight', attribute: 'size' | 'family' | 'height', value: number | string | undefined) => {
    if (!selectedText || !selected?.field || readOnly) return;
    const doc = applyTextMark(selectedText, type, attribute, value);
    if (section) changeSection(updateSectionText(section, language, selected.field, doc));
    else if (selected.id === 'legacy') onChange(updateLegacyText(campaign, language, selected.field, doc));
  };
  const font = selectedText && textMarkValue(selectedText, 'fontFamily', 'family');
  const size = selectedText && textMarkValue(selectedText, 'fontSize', 'size');
  const height = selectedText && textMarkValue(selectedText, 'lineHeight', 'height');
  const sizes = typeof size === 'number' && !fontSizes.includes(size) ? [...fontSizes, size].sort((a, b) => a - b) : fontSizes;
  return <aside className="canvas-inspector" aria-label="Propriedades do elemento"><header><strong>{selected?.kind === 'image' ? 'Imagem' : selected?.kind === 'text' ? 'Texto' : section ? blockRegistry[section.type].name : 'E-mail'}</strong><button aria-label="Recolher propriedades" title="Recolher propriedades" onClick={() => onClose()}><X size={17} /></button></header><div className="canvas-panel-tabs" role="tablist" aria-label="Abas de propriedades">{([['content', 'Conteúdo'], ['style', 'Estilo'], ['advanced', 'Avançado']] as const).map(([key, label]) => <button key={key} role="tab" aria-selected={inspectorTab === key} className={inspectorTab === key ? 'active' : ''} onClick={() => setInspectorTab(key)}>{label}</button>)}</div><div className="canvas-inspector-body" inert={readOnly} aria-disabled={readOnly}>
        {selected && <p className="muted">{section ? blockRegistry[section.type].name : 'Template original'}{selected.field && section ? ' · ' + (blockRegistry[section.type].fields.find(f => f.key === selected.field)?.label ?? '') : ''}</p>}
        {inspectorTab === 'style' && selectedText && <>
          <p className="canvas-panel-context"><strong>Texto inteiro</strong><br />Selecione um trecho no canvas para formatá-lo separadamente.</p>
          <label className="field"><span>Fonte</span>
            <select aria-label="Fonte do texto" value={selectValue(font)} onChange={event => formatSelectedText('fontFamily', 'family', event.target.value || undefined)}>
              {font === mixedTextMark && <option value="mixed" disabled>Misto</option>}
              <option value="">Fonte padrão</option>
              {Object.keys(emailFontFamilies).map(family => <option key={family} value={family}>{family}</option>)}
            </select>
          </label>
          <label className="field"><span>Tamanho da fonte</span>
            <select aria-label="Tamanho da fonte do texto" value={selectValue(size)} onChange={event => formatSelectedText('fontSize', 'size', event.target.value ? Number(event.target.value) : undefined)}>
              {size === mixedTextMark && <option value="mixed" disabled>Misto</option>}
              <option value="">Automático</option>
              {sizes.map(value => <option key={value} value={value}>{value} px</option>)}
            </select>
          </label>
          <label className="field"><span>Espaçamento entre linhas</span>
            <select aria-label="Espaçamento entre linhas" value={selectValue(height)} onChange={event => formatSelectedText('lineHeight', 'height', event.target.value ? Number(event.target.value) : undefined)}>
              {height === mixedTextMark && <option value="mixed" disabled>Misto</option>}
              <option value="">Automático</option>
              {lineHeights.map(value => <option key={value} value={value}>{value.toFixed(1).replace('.', ',')}</option>)}
            </select>
          </label>
        </>}
        {inspectorTab === 'style' && section && blockRegistry[section.type].fields.some(field => field.key === 'label') && <label className="field"><span>Arredondamento dos cantos · {section.settings.buttonRadius ?? (Number(brand.buttonRadius) || 0)} px</span><input aria-label="Radius do botão" type="number" min="0" max="100" value={section.settings.buttonRadius ?? (Number(brand.buttonRadius) || 0)} onChange={event => settings({ buttonRadius: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })} /></label>}
        {inspectorTab === 'content' && <>
        {selected?.kind === 'text' && <p className="canvas-panel-context">Edite o texto diretamente na composição. Selecione um trecho para formatar.</p>}
        {imageKey && <ImagePicker key={`${selected?.id}:${imageKey}:${language}`} label={section ? blockRegistry[section.type].fields.find(field => field.key === imageKey)?.label ?? 'Imagem do bloco' : imageKey === 'heroImage' ? 'Imagem principal' : 'Imagem de aplicação'} value={imageContent[imageKey] || ''} alt={imageContent[imageAlt] || ''} crop={imageCrop} materialId={campaign.materialId} saveState={saveState} onChange={onImageChange} onAlt={onImageAltChange} />}
        {section && selected?.kind === 'block' && <SectionFields section={section} language={language} onChange={changeSection} showDesign={false} />}
        {section && selected?.kind !== 'block' && blockRegistry[section.type].fields.filter(f => f.kind === 'url').map(f => <Field key={f.key} label={f.label} value={section.content[language][f.key]} onChange={event => changeSection({ ...section, content: { ...section.content, [language]: { ...section.content[language], [f.key]: event.target.value } } })} />)}
        {selected?.id === 'legacy' && <><Field label="Link do botão" value={campaign.content[language].ctaUrl} onChange={event => onChange({ content: { ...campaign.content, [language]: { ...campaign.content[language], ctaUrl: event.target.value } } })} />{selected?.field?.startsWith('article') && <Field label="Link do artigo" value={campaign.content[language].articleUrl} onChange={event => onChange({ content: { ...campaign.content, [language]: { ...campaign.content[language], articleUrl: event.target.value } } })} />}</>}
        {!selected && <p className="canvas-panel-context">Selecione um texto, imagem ou bloco para ver seu conteúdo.</p>}
        </>}
        {inspectorTab === 'style' && (!selected ? <><p className="canvas-panel-context">Ajustes gerais da composição.</p><BackgroundEditor label="Fundo do e-mail" value={design.email} onChange={email => onChange({ design: { ...design, email } })} /><BackgroundEditor label="Fundo do conteúdo" value={design.content} onChange={(content, textColor) => onChange({ design: { ...design, content, ...(textColor ? { textColor } : {}) } })} /><ColorField label="Cor do texto do conteúdo" value={design.textColor} onChange={textColor => onChange({ design: { ...design, textColor } })} /></> : section && selected.kind === 'text' ? <><p className="canvas-panel-context">Os ajustes abaixo afetam o bloco inteiro.</p><AlignmentControl label="Alinhamento do bloco" value={section.settings.alignment} onChange={alignment => settings({ alignment })} /><ColorField label="Cor do texto do bloco" value={section.settings.textColor} onChange={textColor => settings({ textColor })} /></> : section && selected.kind === 'block' ? <>
          <label className="field"><span>Estilo do bloco</span><select aria-label="Aplicar estilo do bloco" value="" onChange={event => {
            const presets: Record<string, Partial<Section['settings']>> = { editorial: { background: { kind: 'solid', color: '#FFFFFF' }, textColor: '#111111', padding: 36, alignment: 'left' }, mineral: { background: { kind: 'solid', color: '#F5F3EF' }, textColor: '#111111', padding: 36, alignment: 'center' }, premium: { background: { kind: 'solid', color: '#111111' }, textColor: '#FFFFFF', padding: 40, alignment: 'center' } };
            if (presets[event.target.value]) settings(presets[event.target.value]);
          }}><option value="">Escolher um estilo…</option><option value="editorial">Branco editorial</option><option value="mineral">Mineral</option><option value="premium">Preto premium</option></select></label>
          <AlignmentControl label="Alinhamento do bloco" value={section.settings.alignment} onChange={alignment => settings({ alignment })} />
          <ColorField label="Cor do texto do bloco" value={section.settings.textColor} onChange={textColor => settings({ textColor })} />
          <BackgroundEditor label="Fundo do bloco" value={section.settings.background} onChange={(background, textColor) => settings({ background, ...(textColor ? { textColor } : {}) })} />
          <label>Espaçamento interno · {section.settings.padding} px<input aria-label="Espaçamento interno" type="range" min="0" max="80" step="4" value={section.settings.padding} onChange={event => settings({ padding: Number(event.target.value) })} /></label>
        </> : selected.kind === 'image' ? <p className="canvas-panel-context">Substituição, corte e texto alternativo estão em Conteúdo.</p> : <>
          {legacy && selected?.id === 'legacy' && <AlignmentControl value={campaign.alignment} onChange={alignment => onChange({ alignment })} />}
          <BackgroundEditor label="Fundo do e-mail" value={design.email} onChange={email => onChange({ design: { ...design, email } })} />
          <BackgroundEditor label="Fundo do conteúdo" value={design.content} onChange={(content, textColor) => onChange({ design: { ...design, content, ...(textColor ? { textColor } : {}) } })} />
          <ColorField label="Cor do texto do conteúdo" value={design.textColor} onChange={textColor => onChange({ design: { ...design, textColor } })} />
        </>)}
        {inspectorTab === 'advanced' && <>{section ? <><label><input type="checkbox" checked={section.enabled} onChange={event => changeSection({ ...section, enabled: event.target.checked })} /> Exibir bloco</label>{section.type === 'spacer' && <label>Altura do espaçador<input aria-label="Altura do espaçador" type="range" min="8" max="200" step="4" value={section.settings.height} onChange={event => settings({ height: Number(event.target.value) })} /></label>}</> : <p className="canvas-panel-context">Configurações da composição original.</p>}<button className="button" onClick={() => onAdvanced()}>Configurações avançadas da campanha</button></>}
      </div></aside>;
}
