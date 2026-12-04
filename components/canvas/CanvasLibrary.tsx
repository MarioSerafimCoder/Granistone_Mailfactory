'use client';
import { useState, type ReactNode } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Campaign, TemplateId } from '@/types/campaign';
import type { Section, SectionType } from '@/types/design';
import { blockRegistry, createSection } from '@/blocks/registry';
import { templates } from '@/templates/registry';
import AssetLibrary from '../AssetLibrary';
import SavedDesignLibrary from '../SavedDesignLibrary';

export type LibraryTab = 'structure' | 'blocks' | 'templates' | 'images' | 'saved';

const blockGroups: { title: string; types: SectionType[] }[] = [
  { title: 'Básicos', types: ['headerText', 'bodyText', 'shortText', 'centeredText', 'cta', 'button'] },
  { title: 'Imagens', types: ['singleImage', 'imagePair', 'gallery', 'heroEditorial', 'imageText', 'textImage', 'banner'] },
  { title: 'Produtos', types: ['heroProduct', 'product', 'twoProducts', 'specifications', 'applications'] },
  { title: 'Editorial', types: ['quote'] },
  { title: 'Estrutura', types: ['divider', 'spacer'] },
  { title: 'Institucional', types: ['complementaryFooter'] },
];
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

const friendlyNames: Partial<Record<SectionType, string>> = {
  headerText: 'Título', bodyText: 'Texto', heroEditorial: 'Capa editorial',
  heroProduct: 'Capa de produto', quote: 'Citação', cta: 'Chamada para ação',
};

export default function CanvasLibrary({ campaign, readOnly, insertion, tab: libraryTab, onTab: setLibraryTab,
  onClose, insert, onChooseTemplate, onImage, children }: {
  campaign: Campaign; readOnly: boolean; insertion?: number; tab: LibraryTab; onTab: (tab: LibraryTab) => void;
  onClose: () => void; insert: (section: Section) => void; onChooseTemplate: (template: TemplateId) => void;
  onImage: (url: string, alt: string) => boolean; children: ReactNode;
}) {
  const [blockQuery, setBlockQuery] = useState('');
  const [libraryHint, setLibraryHint] = useState('');
  const sectionCount = campaign.sections?.length ?? 0;
  const words = normalize(blockQuery).trim().split(/\s+/);
  const visibleGroups = libraryTab === 'blocks' ? blockGroups.map(group => ({
    ...group,
    types: group.types.filter(type => {
      const block = blockRegistry[type];
      const names = normalize([friendlyNames[type], block.name, ...block.fields.map(field => field.label),
        block.fields.some(field => field.kind === 'image') ? 'foto fotografia' : ''].join(' '));
      return words.every(word => names.includes(word));
    }),
  })).filter(group => group.types.length > 0) : [];
  return <aside className="canvas-library" aria-label="Biblioteca de blocos"><header><strong>Biblioteca</strong><button aria-label="Recolher biblioteca" title="Recolher biblioteca" onClick={onClose}><X size={17} /></button></header>
        <div className="canvas-panel-tabs" role="tablist" aria-label="Categorias da biblioteca">{([['structure', 'Estrutura'], ['blocks', 'Blocos'], ['saved', 'Salvos'], ['images', 'Imagens'], ['templates', 'Templates']] as const).map(([key, label]) => <button key={key} role="tab" aria-selected={libraryTab === key} className={libraryTab === key ? 'active' : ''} onClick={() => setLibraryTab(key)}>{label}</button>)}</div>
        {children}
        {libraryTab === 'blocks' && <>
          <p className="canvas-panel-context">{insertion === undefined ? 'Adicionar ao final' : 'Inserir na posição ' + (insertion + 1)} · {sectionCount}/40 blocos</p>
          <label className="canvas-search"><Search size={16} /><input aria-label="Buscar blocos" placeholder="Buscar bloco" value={blockQuery} onChange={event => setBlockQuery(event.target.value)} /></label>
          {visibleGroups.map(group => <section className="canvas-library-group" key={group.title}>
            <h3>{group.title}</h3>
            <div className="quick-blocks">{group.types.map(type => <button className="canvas-block-card" key={type} disabled={readOnly || sectionCount >= 40} onClick={() => insert(createSection(type))}>
              <span className={'canvas-block-mini mini-' + type} aria-hidden="true"><i /><i /><i /></span>
              <span>{friendlyNames[type] ?? blockRegistry[type].name}</span><Plus size={14} />
            </button>)}</div>
          </section>)}
          {!visibleGroups.length && <p className="muted">Nenhum bloco encontrado.</p>}
        </>}
        {libraryTab === 'templates' && <><p className="canvas-panel-context">Escolha um template para ver a prévia.</p><div className="quick-blocks">{templates.map(template => <button className="canvas-block-card" key={template.id} disabled={readOnly} aria-pressed={campaign.template === template.id} onClick={() => { if (campaign.template !== template.id) onChooseTemplate(template.id); }}><span className="canvas-block-mini mini-template" aria-hidden="true"><i /><i /><i /></span><span>{template.name}</span></button>)}</div></>}
        {libraryTab === 'images' && <><p className="canvas-panel-context">Selecione uma imagem no e-mail para substituí-la por um arquivo da biblioteca ou de um material.</p>{libraryHint && <p role="status" className="canvas-panel-context">{libraryHint}</p>}<AssetLibrary embedded lazy materialId={campaign.materialId} onSelect={asset => { setLibraryHint(readOnly ? 'Edição indisponível neste momento.' : onImage(asset.url, asset.alt) ? 'Imagem aplicada.' : 'Selecione primeiro uma imagem na composição.'); }} /></>}
        {libraryTab === 'saved' && <SavedDesignLibrary kind="block" onUse={design => { if (design.kind === 'block') insert(design.payload); }} />}
  </aside>;
}
