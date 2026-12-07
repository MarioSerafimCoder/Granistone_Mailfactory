'use client';
import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, GripVertical, Images, LayoutGrid, MoreHorizontal, PanelLeftOpen, PanelRightOpen, Plus, Settings2, Trash2, X } from 'lucide-react';
import type { BrandSettings, Campaign, Language, TemplateId, TemplateRowId } from '@/types/campaign';
import type { Section } from '@/types/design';
import { blockRegistry } from '@/blocks/registry';
import { duplicateSection, duplicateTemplateRow } from '@/blocks/model';
import { defaultDesign } from '@/lib/tokens/backgrounds';
import CanvasReview, { reviewFieldLabel, reviewImage } from './CanvasReview';
import type { PreflightCheck } from '@/types/online';
import { GranistoneHeader, GranistoneFooter } from '@/components/email/brand';
import { recoverPreviewLogo } from '@/components/email/preview-logo';
import type { SaveState } from '@/lib/use-studio';
import { SectionContent, TemplateContent, backgroundStyle, type CanvasSelection } from './CanvasContent';
import CanvasInspector, { type InspectorTab } from './CanvasInspector';
import SavedDesignDialog from '../SavedDesignDialog';
import CanvasLibrary, { type LibraryTab } from './CanvasLibrary';
import { blockLabels } from '@/templates/registry';
import { compositionRows, placeSection, removeTemplateRow, usesTemplateLayout } from '@/templates/layout';
import { Field } from '../ui';

const rowKey = (row: ReturnType<typeof compositionRows>[number]) => row.section ? row.id : `template:${row.id}`;

export default function VisualWorkspace({ active, historyVersion, onChooseTemplate, onSettings, campaign, brand, language, readOnly, onChange, onUndo, onRedo, saveState, onAdvanced, review, onReviewClose, onLanguage, onFinalPreview, onExport, onPublish, canPublish }: {
  active: boolean; historyVersion: number; onChooseTemplate: (template: TemplateId) => void; onSettings: () => void;
  campaign: Campaign; brand: BrandSettings; language: Language; readOnly: boolean; onChange: (patch: Partial<Campaign>, group?: string) => void;
  onUndo: () => void; onRedo: () => void; saveState: SaveState; onAdvanced: (tab?: 'content' | 'blocks' | 'design') => void; review: boolean; onReviewClose: () => void; onLanguage: (language: Language) => void;
  onFinalPreview: () => void; onExport: () => void; onPublish: () => void; canPublish: boolean;
}) {
  const [removedAt, setRemovedAt] = useState<number>();
  const [selection, setSelected] = useState<CanvasSelection>();
  const [library, setLibrary] = useState(false), [inspector, setInspector] = useState(false);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('blocks');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [insertion, setInsertion] = useState<number>();
  const [saving, setSaving] = useState<Section>();
  const [dragging, setDragging] = useState<string>(), [drop, setDrop] = useState<{ id: string; after: boolean }>();
  const stage = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ pointerId: number; id: string; x: number; y: number; lastX: number; lastY: number; target?: { id: string; after: boolean } } | undefined>(undefined);
  const sections = campaign.sections;
  const legacy = usesTemplateLayout(campaign);
  const rows = compositionRows(campaign);
  const sectionCount = sections?.length ?? 0;
  const activeSection = sections?.find(s => s.id === selection?.id);
  const activeSelection = activeSection ? activeSection.enabled || selection?.kind === 'block' : legacy && selection?.id === 'legacy';
  const selected = activeSelection ? selection : undefined;
  const section = selected ? activeSection : undefined;
  const design = campaign.design ?? defaultDesign();
  const select = (next: CanvasSelection) => {
    setSelected(next);
    const sameElement = selected?.id === next.id && selected.kind === next.kind && selected.field === next.field;
    if (!sameElement || !inspector) setInspectorTab(next.kind === 'image' ? 'content' : 'style');
    setInspector(true);
  };
  const changeSection = (next: Section, group?: string) => onChange({ sections: sections?.map(s => s.id === next.id ? next : s) }, group);
  const insert = (source: Section) => {
    if (readOnly || sectionCount >= 40) return;
    const next = duplicateSection(source);
    onChange({ sections: placeSection(campaign, next, insertion ?? rows.length), templateLayout: legacy ? true : undefined });
    setSelected({ id: next.id, kind: 'block' }); setInsertion(undefined); setLibrary(false);
    requestAnimationFrame(() => document.querySelector(`[data-canvas-block="${next.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  const moveBy = (section: Section, index: number, direction: -1 | 1) => onChange({ sections: placeSection(campaign, section, index + (direction === -1 ? -1 : 2), true) });
  const duplicateRow = (row: typeof rows[number], index: number) => {
    if (readOnly) return;
    const copies = row.section ? [duplicateSection(row.section)] : duplicateTemplateRow(campaign, row.id);
    if (sectionCount + copies.length > 40) return;
    let next = campaign;
    copies.forEach((copy, offset) => { next = { ...next, sections: placeSection(next, copy, index + 1 + offset), ...(legacy ? { templateLayout: true as const } : {}) }; });
    onChange({ sections: next.sections, ...(legacy ? { templateLayout: true } : {}) });
    if (copies[0]) select({ id: copies[0].id, kind: 'block' });
  };
  const remove = (id: string, templateRow?: TemplateRowId) => {
    if (readOnly) return;
    onChange(templateRow ? removeTemplateRow(campaign, templateRow) : { sections: sections?.filter(s => s.id !== id) });
    setSelected(undefined);
    setRemovedAt(historyVersion + 1);
  };
  useEffect(() => {
    if (!active || readOnly) return;
    const keydown = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('dialog,[role="dialog"]')) return;
      if (event.key === 'Escape') { pointer.current = undefined; setDragging(undefined); setDrop(undefined); setSelected(undefined); setInspector(false); setLibrary(false); setInsertion(undefined); target.blur(); return; }
      if (target.closest('input,textarea,select,[contenteditable="true"]')) return;
      if (event.key === 'Delete' && stage.current?.contains(target) && selected && sections?.some(s => s.id === selected.id)) { event.preventDefault(); remove(selected.id); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  useEffect(() => {
    if (!active || !dragging || readOnly) return;
    let frame = 0;
    const scroll = () => {
      const p = pointer.current, host = stage.current;
      if (!p || !host) return;
      const bounds = host.getBoundingClientRect();
      const direction = p.lastY < bounds.top + 60 ? -1 : p.lastY > bounds.bottom - 60 ? 1 : 0;
      if (direction) {
        host.scrollTop += direction * 12;
        const card = document.elementFromPoint(p.lastX, Math.min(bounds.bottom - 2, Math.max(bounds.top + 2, p.lastY)))?.closest<HTMLElement>('[data-canvas-row]');
        if (card && card.dataset.canvasRow !== p.id) {
          const rect = card.getBoundingClientRect(); p.target = { id: card.dataset.canvasRow!, after: p.lastY > rect.top + rect.height / 2 };
          const target = p.target;
          setDrop(old => old?.id === target.id && old?.after === target.after ? old : target);
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [active, dragging, readOnly]);
  function start(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (readOnly || event.button !== 0) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { pointerId: event.pointerId, id, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY };
    select({ id, kind: 'block' });
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const p = pointer.current; if (!p || event.pointerId !== p.pointerId || readOnly) return;
    p.lastX = event.clientX; p.lastY = event.clientY;
    if (!dragging && Math.abs(event.clientY - p.y) + Math.abs(event.clientX - p.x) < 5) return;
    setDragging(p.id);
    const card = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-canvas-row]');
    if (card && card.dataset.canvasRow !== p.id) { const rect = card.getBoundingClientRect(); p.target = { id: card.dataset.canvasRow!, after: event.clientY > rect.top + rect.height / 2 }; }
    else p.target = undefined;
    setDrop(p.target);
  }
  function stop(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const p = pointer.current; if (!p || p.pointerId !== event.pointerId) return;
    if (!cancel && !readOnly && p.target && sections) {
      const section = sections.find(s => s.id === p.id), target = rows.findIndex(row => rowKey(row) === p.target?.id);
      if (section && target >= 0) onChange({ sections: placeSection(campaign, section, target + (p.target.after ? 1 : 0), true) });
    }
    pointer.current = undefined; setDragging(undefined); setDrop(undefined);
  }
  const addAt = (index: number) => <button className="canvas-insert" disabled={readOnly || sectionCount >= 40} aria-label={`Inserir bloco na posição ${index + 1}`} onClick={() => { setInsertion(index); setLibraryTab('blocks'); setLibrary(true); }}><Plus size={13} /></button>;
  const closeLibrary = () => { setLibrary(false); setInsertion(undefined); };
  const imageKey = selected?.kind === 'image' ? selected.field : undefined;
  const imageAlt = imageKey === 'image2' ? 'alt2' : imageKey === 'image3' ? 'alt3' : imageKey === 'applicationImage' ? 'applicationAlt' : imageKey === 'heroImage' ? 'heroAlt' : 'alt';
  const imageChange = (value: string, alt?: string) => {
    if (!imageKey || readOnly) return;
    if (section) {
      const content = structuredClone(section.content);
      for (const lang of ['pt', 'en', 'es'] as const) content[lang][imageKey] = value;
      if (alt) content[language][imageAlt] = alt;
      changeSection({ ...section, content });
    } else {
      const content = structuredClone(campaign.content);
      for (const lang of ['pt', 'en', 'es'] as const) Object.assign(content[lang], { [imageKey]: value });
      if (alt) Object.assign(content[language], { [imageAlt]: alt });
      onChange({ content });
    }
  };
  const imageAltChange = (value: string) => section ? changeSection({ ...section, content: { ...section.content, [language]: { ...section.content[language], [imageAlt]: value } } }) : onChange({ content: { ...campaign.content, [language]: { ...campaign.content[language], [imageAlt]: value } } });
  function locateIssue(lang: Language, check: PreflightCheck) {
    onLanguage(lang);
    onReviewClose();
    if (check.field === 'composition') {
      setInsertion(undefined);
      setLibraryTab('blocks');
      setLibrary(true);
      return;
    }
    const targetSection = sections?.find(item => item.id === check.sectionId);
    const field = targetSection && blockRegistry[targetSection.type].fields.find(item => item.key === check.field);
    if (targetSection) {
      const image = field?.kind === 'image' || field?.kind === 'alt';
      setSelected(image ? { id: targetSection.id, field: field.key.replace(/^alt/, 'image'), kind: 'image' }
        : { id: targetSection.id, kind: 'block' });
    } else {
      const image = reviewImage(check.id);
      if (image) setSelected({ id: 'legacy', field: image, kind: 'image' });
      else if (check.id === 'cta' || check.id === 'article') {
        setSelected({ id: 'legacy', field: check.id === 'cta' ? 'cta' : 'articleTitle', kind: 'text' });
      } else setSelected(undefined);
    }
    setInspectorTab(check.field === 'background' ? 'style' : 'content');
    setInspector(true);

    requestAnimationFrame(() => {
      const host = stage.current;
      const label = field?.label ?? reviewFieldLabel(check.id);
      const image = reviewImage(check.id);
      const legacyImageLabel = image === 'heroImage' ? 'Editar Imagem principal' : 'Editar Imagem de aplicação';
      const row = check.sectionId ? host?.querySelector<HTMLElement>('[data-canvas-block="' + check.sectionId + '"]') : host;
      const control = [...(row?.querySelectorAll<HTMLElement>('input, [role="textbox"], .canvas-picture') ?? [])].find(element =>
        image ? element.getAttribute('aria-label') === legacyImageLabel
          : element.getAttribute('aria-label') === label || (element instanceof HTMLInputElement && element.labels?.[0]?.textContent?.trim() === label));
      const targetLabel = check.id === 'cta' ? 'Link do botão' : check.id === 'article' ? 'Link do artigo' : field?.label;
      const inspectorInput = [...(host?.parentElement?.querySelectorAll<HTMLInputElement>('.canvas-inspector input') ?? [])]
        .find(input => targetLabel && input.labels?.[0]?.textContent?.trim() === targetLabel);
      const destination = control ?? (check.sectionId ? row : undefined);
      destination?.scrollIntoView({ block: 'center' });
      // Focusing a block or an inline editor would override the review's content tab.
      if (control instanceof HTMLInputElement) control.focus({ preventScroll: true });
      else if (inspectorInput) inspectorInput.focus();
      else if (control?.matches('[contenteditable="true"]')) control.focus({ preventScroll: true });
    });
  }
  return <div className="visual-workspace">
    <div className="visual-columns">
      {library ? <CanvasLibrary key={campaign.template} campaign={campaign} readOnly={readOnly} insertion={insertion} tab={libraryTab} onTab={setLibraryTab} onClose={closeLibrary} insert={insert} onChooseTemplate={onChooseTemplate}
        onImage={(url, alt) => {
          if (!imageKey || readOnly) return false;
          imageChange(url, alt);
          return true;
        }}>
        {libraryTab === 'structure' && <section className="canvas-structure">
          <p className="canvas-panel-context">Cabeçalho e rodapé da marca são fixos.</p>
          {rows.map((row, index) => {
            const { id, section: item } = row, key = rowKey(row);
            const name = item ? blockRegistry[item.type].name : id === 'heading' ? 'Título e abertura' : blockLabels[id];
            return <div className="canvas-structure-row" key={key}>
              <button className={selected?.id === id ? 'active' : ''} onClick={() => {
                if (item) select({ id, kind: 'block' });
                document.querySelector(`[data-canvas-row="${key}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              }}><span>{String(index + 1).padStart(2, '0')}</span>{name}</button>
              {item && <div>
                <button aria-label={`Subir ${name}`} disabled={readOnly || index === 0} onClick={() => moveBy(item, index, -1)}><ArrowUp size={15} /></button>
                <button aria-label={`Descer ${name}`} disabled={readOnly || index === rows.length - 1} onClick={() => moveBy(item, index, 1)}><ArrowDown size={15} /></button>
              </div>}
              <button disabled={readOnly || sectionCount >= 40} aria-label={`Duplicar ${name}`} title={`Duplicar ${name}`} onClick={() => duplicateRow(row, index)}><Copy size={15} /></button>
              <button disabled={readOnly} aria-label={`Excluir ${name}`} title={`Excluir ${name}`} onClick={() => { if (row.section) remove(id); else remove(id, row.id); }}><Trash2 size={15} /></button>
            </div>;
          })}
        </section>}
      </CanvasLibrary> : <div className="canvas-panel-rail"><button aria-label="Abrir biblioteca" title="Abrir biblioteca" onClick={() => setLibrary(true)}><PanelLeftOpen size={19} /></button><button aria-label="Abrir estrutura" title="Estrutura" onClick={() => { setLibraryTab('structure'); setLibrary(true); }}><LayoutGrid size={18} /></button><button aria-label="Abrir imagens e materiais" title="Imagens e materiais" onClick={() => { setLibraryTab('images'); setLibrary(true); }}><Images size={18} /></button><button aria-label="Abrir templates" title="Templates" onClick={() => { setLibraryTab('templates'); setLibrary(true); }}><LayoutGrid size={18} /></button></div>}
      <div className="visual-stage" ref={stage} onClick={event => { if (!(event.target as HTMLElement).closest('[data-canvas-block],.canvas-text,.canvas-picture')) { setSelected(undefined); setInspectorTab('style'); } }}>
        <div className="canvas-envelope"><Field label="Assunto" disabled={readOnly} value={campaign.content[language].subject} onChange={event => onChange({ content: { ...campaign.content, [language]: { ...campaign.content[language], subject: event.target.value } } }, 'subject:' + language)} /><Field label="Preheader" disabled={readOnly} value={campaign.content[language].preheader} onChange={event => onChange({ content: { ...campaign.content, [language]: { ...campaign.content[language], preheader: event.target.value } } }, 'preheader:' + language)} />
        {!readOnly && <div className="canvas-stage-actions">
          <button className="button" disabled={sectionCount >= 40} onClick={event => {
            event.stopPropagation();
            setInsertion(undefined); setLibraryTab('blocks'); setLibrary(true);
          }}><Plus size={15} /> Adicionar bloco</button>
        </div>}
        </div>
        <div className="visual-email" aria-label="Composição do e-mail" style={{ ...backgroundStyle(design.content), color: design.textColor, '--button-radius': `${Math.max(0, Math.min(100, Number(brand.buttonRadius) || 0))}px` } as React.CSSProperties}>
          <table className="canvas-brand" role="presentation" aria-label="Cabeçalho fixo" onErrorCapture={event => {
            if (event.target instanceof HTMLImageElement) recoverPreviewLogo(event.target);
          }}><tbody dangerouslySetInnerHTML={{ __html: GranistoneHeader(brand) }} /></table>
          <TemplateContent campaign={campaign} language={language} readOnly={readOnly} onChange={onChange} onSelect={select} onUndo={onUndo} onRedo={onRedo}>
          {original => <>{addAt(0)}{rows.map(({ id, section: s }, index) => {
            if (!s) {
              if (!original[id]) return null;
              const key = rowKey({ id });
              const dropClass = drop?.id === key ? drop.after ? ' drop-after' : ' drop-before' : '';
              const name = id === 'heading' ? 'Título e abertura' : blockLabels[id];
              return <Fragment key={key}><div data-canvas-row={key} className={'canvas-template-row' + dropClass}>{!readOnly && <div className="canvas-block-actions"><span>{name}</span><button aria-label={`Duplicar ${name}`} title={`Duplicar ${name}`} disabled={sectionCount >= 40} onClick={event => { event.stopPropagation(); duplicateRow(rows[index], index); }}><Copy size={16} /></button><button aria-label={`Excluir ${name}`} title={`Excluir ${name}`} onClick={event => { event.stopPropagation(); remove(id, id); }}><Trash2 size={16} /></button></div>}{original[id]}</div>{addAt(index + 1)}</Fragment>;
            }
            return <div key={s.id}>
            <article tabIndex={0} data-canvas-block={s.id} data-canvas-row={s.id} aria-label={`Bloco ${index + 1}: ${blockRegistry[s.type].name}`} className={`canvas-block${selected?.id === s.id ? ' selected' : ''}${!s.enabled ? ' hidden-block' : ''}${dragging === s.id ? ' dragging' : ''}${drop?.id === s.id ? drop.after ? ' drop-after' : ' drop-before' : ''}`} onClick={() => { if (selected?.id !== s.id) select({ id: s.id, kind: 'block' }); }} onFocus={event => { if (event.target === event.currentTarget) select({ id: s.id, kind: 'block' }); }}>
              {!readOnly && <div className="canvas-block-actions" aria-label="Ações do bloco" onClick={event => event.stopPropagation()}>
                <button className="canvas-grip" aria-label="Arrastar bloco" title="Arraste para mover; use Subir e Descer pelo teclado" onPointerDown={event => start(event, s.id)} onPointerMove={move} onPointerUp={event => stop(event)} onPointerCancel={event => stop(event, true)} onLostPointerCapture={event => stop(event, true)}><GripVertical size={16} /></button>
                <span>{blockRegistry[s.type].name}</span>
                <button aria-label="Editar bloco" onClick={() => { select({ id: s.id, kind: 'block' }); setInspectorTab('content'); setInspector(true); }}><Settings2 size={14} /></button>
                <button aria-label="Duplicar bloco" disabled={sectionCount >= 40} onClick={() => { const copy = duplicateSection(s); onChange({ sections: placeSection(campaign, copy, index + 1) }); select({ id: copy.id, kind: 'block' }); }}><Copy size={14} /></button>
                <button aria-label={s.enabled ? 'Ocultar bloco' : 'Exibir bloco'} onClick={() => changeSection({ ...s, enabled: !s.enabled })}><Eye size={14} /></button>
                <button aria-label="Remover bloco" onClick={() => remove(s.id)}><Trash2 size={14} /></button>
                <details className="canvas-block-more"><summary aria-label="Mais opções do bloco" title="Mais opções"><MoreHorizontal size={17} /></summary><div>
                  <button aria-label="Subir bloco" disabled={index === 0} onClick={() => moveBy(s, index, -1)}><ArrowUp size={14} /> Subir</button>
                  <button aria-label="Descer bloco" disabled={index === rows.length - 1} onClick={() => moveBy(s, index, 1)}><ArrowDown size={14} /> Descer</button>
                  <button aria-label="Propriedades do bloco" onClick={() => { select({ id: s.id, kind: 'block' }); setInspectorTab('style'); setInspector(true); }}><Settings2 size={14} /> Propriedades</button>
                  <button aria-label="Salvar bloco reutilizável" onClick={() => setSaving(s)}>Salvar como bloco</button>
                </div></details>
              </div>}
              {!s.enabled ? <button className="canvas-hidden-label" onClick={() => { select({ id: s.id, kind: 'block' }); setInspector(true); }}>Bloco oculto · {blockRegistry[s.type].name}</button> : <SectionContent campaign={campaign} section={s} language={language} readOnly={readOnly} onChange={changeSection} onSelect={select} onUndo={onUndo} onRedo={onRedo} />}
            </article>{addAt(index + 1)}
            </div>;
          })}</>}
          </TemplateContent>
          <table className="canvas-brand" role="presentation" aria-label="Rodapé fixo" onClick={event => event.preventDefault()}><tbody dangerouslySetInnerHTML={{ __html: GranistoneFooter(brand, language) }} /></table>
        </div><p className="canvas-footnote">600 px · {language.toUpperCase()} · Cabeçalho e rodapé configurados em Marca</p>
      </div>
      {inspector ? <CanvasInspector campaign={campaign} brand={brand} language={language} readOnly={readOnly} saveState={saveState}
        selected={selected} section={section} tab={inspectorTab} onTab={setInspectorTab} onClose={() => setInspector(false)}
        onChange={onChange} changeSection={changeSection} onImageChange={imageChange} onImageAltChange={imageAltChange} onAdvanced={() => onAdvanced()} /> : <div className="canvas-panel-rail right"><button aria-label="Abrir propriedades" title="Abrir propriedades" onClick={() => { setInspectorTab(selected ? selected.kind === 'block' ? 'style' : 'content' : 'style'); setInspector(true); }}><PanelRightOpen size={19} /></button></div>}
    </div>
    {removedAt === historyVersion && <div className="canvas-remove-notice">
      <span role="status">Bloco removido.</span>
      <button className="text-button" onClick={() => { onUndo(); setRemovedAt(undefined); }}>Desfazer remoção</button>
      <button className="icon-button" aria-label="Dispensar aviso de remoção" onClick={() => setRemovedAt(undefined)}><X size={14} /></button>
    </div>}
    {saving && !readOnly && <SavedDesignDialog initial={{ kind: 'block', payload: saving }} onClose={() => setSaving(undefined)} />}
    {review && <CanvasReview campaign={campaign} brand={brand} canPublish={canPublish} onClose={onReviewClose}
      onPreview={onFinalPreview} onPublish={onPublish} onExport={onExport} onLocate={locateIssue} onSettings={onSettings} />}
  </div>;
}
