'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  Monitor,
  Smartphone,
  Languages,
} from 'lucide-react';
import type { BrandSettings, Campaign, Language, TemplateId } from '@/types/campaign';
import { campaignTypes, statuses } from '@/types/campaign';
import { changeTemplate, languages, languageStates } from '@/campaigns/model';
import { saveLabels } from '@/lib/workspace-sync';
import { editorName, activityTime } from '@/lib/workspace-display';
import type { SyncMetadata } from '@/types/workspace';
import { templates, getTemplate, blockLabels } from '@/templates/registry';
import { Field, Select, TextArea, Modal } from './ui';
import ContentFields from './ContentFields';
import { ExportDialog } from './ExportDialog';
import PublishDialog from './PublishDialog';
import type { SaveState } from '@/lib/use-studio';
import { renderEmail } from '@/export/render';
import { recoverPreviewLogo } from '@/components/email/preview-logo';
import TemplateThumbnail from './TemplateThumbnail';
import { sameEditorValue } from '@/lib/editor-equality';
import TranslateDialog from './TranslateDialog';
import SectionsEditor from './SectionsEditor';
import BackgroundEditor, { ColorField } from './BackgroundEditor';
import AlignmentControl from './AlignmentControl';
import SavedDesignDialog from './SavedDesignDialog';
import { blueprintFromCampaign, convertSections } from '@/blocks/model';
import { defaultDesign } from '@/lib/tokens/backgrounds';
import VisualWorkspace from './canvas/VisualWorkspace';
import { useCampaignHistory } from '@/lib/use-campaign-history';
import { compositionRows, placeSection, usesTemplateLayout } from '@/templates/layout';
const compactSaveLabels = { ...saveLabels, local: 'Salvo local', offline: 'Offline · pendente', paused: 'Pendente' };
export default function CampaignEditor({
  campaign,
  brand,
  onChange,
  onBack,
  onSettings,
  saveState,
  campaignRevision,
  activity,
  onHistory,
  readOnly = false,
  onDuplicate,
  leaseControls,
  onSync,
  campaignChoices,
  onSwitchCampaign,
}: {
  campaign: Campaign;
  brand: BrandSettings;
  onChange: (c: Campaign) => void;
  onBack: () => void;
  onSettings: () => void;
  saveState: SaveState;
  campaignRevision?: number;
  activity?: NonNullable<SyncMetadata['activity']>[string];
  onHistory: () => void;
  readOnly?: boolean;
  onDuplicate?: () => void;
  leaseControls?: ReactNode;
  onSync?: () => void;
  campaignChoices?: Pick<Campaign, 'id' | 'title'>[];
  onSwitchCampaign?: (id: string) => void;
}) {
  const [language, setLanguage] = useState<Language>(campaign.language === 'EN' ? 'en' : campaign.language === 'ES' ? 'es' : 'pt');
  const history = useCampaignHistory(campaign, language, readOnly, onChange);
  const [advanced, setAdvanced] = useState(false), [review, setReview] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [editImages, setEditImages] = useState(true);
  const canvasActive = editImages && !advanced;
  const [templateChoice, setTemplateChoice] = useState<TemplateId>();
  const targetTemplate = templateChoice && getTemplate(templateChoice);
  const templatePreview = useMemo(() => templateChoice ? changeTemplate(campaign, templateChoice) : undefined, [campaign, templateChoice]);
  useEffect(() => {
    if (readOnly || (!canvasActive && !advanced)) return;
    const keydown = (event: KeyboardEvent) => {
      if (!(event.target instanceof HTMLElement) || event.target.closest('input,textarea,select,[contenteditable="true"],dialog,[role="dialog"]')) return;
      if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        if (event.shiftKey || event.key.toLowerCase() === 'y') history.redo(); else history.undo();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [advanced, canvasActive, history, readOnly]);
  const [saveTemplate, setSaveTemplate] = useState(false), [converting, setConverting] = useState(false);
  const [notice, setNotice] = useState('');
  const design = campaign.design ?? defaultDesign();
  const legacy = usesTemplateLayout(campaign);
  const sections = useMemo(() => compositionRows(campaign).flatMap(row => row.section ? [row.section] : []), [campaign]);
  const conversion = useMemo(() => converting ? convertSections(campaign) : [], [campaign, converting]);
  const [translateTarget, setTranslateTarget] = useState<'en' | 'es'>();
  const [tab, setTab] = useState('content');
  const [mobile, setMobile] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [loadedPreview, setLoadedPreview] = useState('');
  const previewInput = useMemo(() => ({
    language, brand, content: campaign.content[language], rich: campaign.richFields?.[language],
    template: campaign.template, templateLayout: campaign.templateLayout, blocks: campaign.blocks,
    alignment: campaign.alignment, design: campaign.design, removedRows: campaign.removedTemplateRows,
    sections: campaign.sections?.map(({ content, richBody, richFields, ...section }) => ({
      ...section, content: content[language], richBody: richBody?.[language], richFields: richFields?.[language],
    })),
    fallbackTitle: campaign.content[language].subject ? undefined : campaign.title,
  }), [brand, campaign, language]);
  const [preview, setPreview] = useState<{ html: string; error: string; input: typeof previewInput }>();
  const currentPreview = preview && sameEditorValue(preview.input, previewInput);
  const samePreviewView = preview?.input.language === language && preview.input.template === campaign.template;
  const previewSource = samePreviewView ? preview.html : '';
  const previewError = currentPreview ? preview.error : '';
  const ready = !!currentPreview && !!previewSource;
  const needsHtml = !canvasActive || exportOpen;
  useEffect(() => {
    if (!needsHtml || currentPreview) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      renderEmail(campaign, language, brand)
        .then(html => { if (!cancelled) setPreview({ html, input: previewInput, error: '' }); })
        .catch((error: Error) => {
          if (!cancelled) setPreview({ html: '', input: previewInput, error: error.message || 'Não foi possível gerar a prévia.' });
        });
    }, canvasActive ? 0 : 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [brand, campaign, canvasActive, currentPreview, language, needsHtml, previewInput]);
  const update = history.change;
  const states = languageStates(campaign);
  const plannedLanguages = languages(campaign);
  const updateSections = (sections: NonNullable<Campaign['sections']>) => update({ sections, templateLayout: legacy ? true : undefined });
  const reorderSection = (from: number, to: number) => {
    const rows = compositionRows(campaign);
    const target = rows.findIndex(row => row.section?.id === sections[to]?.id);
    if (target >= 0 && sections[from] && from !== to) updateSections(placeSection(campaign, sections[from], target + (from < to ? 1 : 0), true));
  };
  const resolvedIssues = (field: NonNullable<Campaign['importIssues']>[number]['field']) =>
    campaign.importIssues?.filter((issue) => issue.field !== field);
  function reorder(index: number, direction: number) {
    const blocks = [...campaign.blocks];
    if (index + direction < 0 || index + direction >= blocks.length) return;
    [blocks[index], blocks[index + direction]] = [blocks[index + direction], blocks[index]];
    update({ blocks });
  }
  return (
    <div className="editor-page">
      <header className="editor-heading">
        <div className="editor-name">
          <button className="icon-button" title="Voltar às campanhas" aria-label="Voltar às campanhas" onClick={onBack}>
            <ArrowLeft size={20} />
          </button>
          <div className="editor-title-group">
            <span className="editor-title-label">{campaign.demo ? 'DEMONSTRAÇÃO' : 'CAMPANHA'}</span>
            {renaming && !readOnly ? <input autoFocus className="editor-title-input" aria-label="Título da campanha no editor" value={campaign.title} onChange={event => update({ title: event.target.value }, 'campaign:title')} onBlur={() => setRenaming(false)} onKeyDown={event => { if (['Enter', 'Escape'].includes(event.key)) setRenaming(false); }} /> : <h1 className="editor-title-heading">{readOnly ? campaign.title : <button title="Clique para renomear a campanha" onClick={() => setRenaming(true)}>{campaign.title}</button>}</h1>}
          </div>
          {leaseControls}
        </div>
        <div className="editor-global-tools">
          <div className="language-tabs" aria-label="Idioma do canvas">{(['pt', 'en', 'es'] as const).map(lang => <button key={lang} aria-label={lang === 'pt' ? 'PORTUGUÊS' : lang === 'en' ? 'ENGLISH' : 'ESPAÑOL'} aria-describedby={lang === language ? 'editor-language-status' : undefined} aria-pressed={language === lang} title={(lang === 'pt' ? 'Português' : lang === 'en' ? 'English' : 'Español') + ' · ' + (plannedLanguages.includes(lang) ? states[lang].status : 'Fora do planejamento')} className={language === lang ? 'active' : ''} onClick={() => setLanguage(lang)}>{lang.toUpperCase()}</button>)}</div>
          <span className="editor-language-status" id="editor-language-status">{plannedLanguages.includes(language) ? states[language].status : 'Fora do planejamento'}</span>
          {!readOnly && <details className="editor-translate">
            <summary className="button"><Languages size={15} /> Traduzir</summary>
            <div aria-label="Traduzir a partir do português">
              <button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setTranslateTarget('en'); }}>Converter para inglês</button>
              <button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setTranslateTarget('es'); }}>Converter para espanhol</button>
            </div>
          </details>}
          <div className="editor-history-tools"><button className="icon-button" title="Desfazer · Ctrl+Z" aria-label="↶ Desfazer" disabled={!history.canUndo} onClick={history.undo}>↶</button><button className="icon-button" title="Refazer · Ctrl+Shift+Z" aria-label="↷ Refazer" disabled={!history.canRedo} onClick={history.redo}>↷</button></div>
          <span className={`save-indicator save-${saveState}`} role={['error', 'conflict'].includes(saveState) ? 'alert' : 'status'} title={saveLabels[saveState]}>
            <Check size={14} aria-hidden="true" />
            {compactSaveLabels[saveState]}
          </span>
        </div>
        <div className="editor-heading-actions">
          <div className="editor-view-switch" role="group" aria-label="Modo de visualização"><button aria-label="Editar no canvas" className={editImages && !advanced ? 'active' : ''} aria-pressed={editImages && !advanced} onClick={() => { setEditImages(true); setAdvanced(false); }}><span className="mode-full">Editar no canvas</span><span className="mode-short">Editar</span></button><button aria-label="Visualizar final" className={!editImages && !advanced ? 'active' : ''} aria-pressed={!editImages && !advanced} onClick={() => { setEditImages(false); setAdvanced(false); }}><span className="mode-full">Visualizar final</span><span className="mode-short">Prévia</span></button></div>
          {campaignRevision && <button className="button editor-history" onClick={onHistory}>Histórico</button>}
          <button className="button primary editor-review-publish" onClick={() => { setReview(true); setEditImages(true); setAdvanced(false); }}>Revisar e publicar</button>
          <details className="editor-secondary"><summary className="icon-button" aria-label="Mais ações" title="Mais ações">•••</summary><div>
            <button className="button" onClick={() => setExportOpen(true)}>Exportar HTML</button>
            <button className="button" onClick={() => { setEditImages(false); setAdvanced(false); }}>Visualizar HTML final</button>
            {onDuplicate && <button className="button" title="Criar uma cópia completa desta campanha" onClick={onDuplicate}>Duplicar campanha</button>}
            <button className="button" title="Criar um modelo reutilizável com textos para preencher" disabled={readOnly} onClick={() => setSaveTemplate(true)}>Salvar como template</button>
            <button className="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setAdvanced(true); setTab('content'); }}>Configurações avançadas</button>
            {advanced && <button className="button" onClick={() => { setAdvanced(false); setEditImages(true); }}>Fechar configurações</button>}
            {onSync && <button className="button" onClick={onSync}>Sincronizar agora</button>}
            {!!campaignChoices?.length && onSwitchCampaign && <label className="editor-overflow-status">Trocar campanha<select aria-label="Trocar campanha" value="" onChange={event => { if (event.target.value) onSwitchCampaign(event.target.value); }}><option value="">Escolher campanha…</option>{campaignChoices.filter(item => item.id !== campaign.id).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
            <label className="editor-overflow-status">Status {language.toUpperCase()}<select aria-label="Status da campanha" disabled={readOnly} value={states[language].status} onChange={(e) => update({ status: e.target.value as Campaign['status'] })}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
            {activity?.updatedAt && <small className="editor-activity" title={activityTime(activity.updatedAt)}>Última alteração por {editorName(activity.updatedBy)} · {activityTime(activity.updatedAt)}</small>}
          </div></details>
        </div>
      </header>
      {notice && <p className="action-feedback" role="status">{notice} <button type="button" className="text-button" aria-label="Dispensar mensagem" onClick={() => setNotice('')}>Fechar</button></p>}
      {!!campaign.importIssues?.length && (
        <div className="import-issue-banner" role="status">
          <AlertCircle size={17} />
          <div>
            <strong>Revise os dados trazidos da planilha</strong>
            <span>{campaign.importIssues.map((issue) => issue.message).join(' ')}</span>
          </div>
        </div>
      )}
      <div hidden={!canvasActive}>
        <VisualWorkspace key={campaign.template} active={canvasActive} historyVersion={history.version} onChooseTemplate={setTemplateChoice} onSettings={onSettings} campaign={campaign} brand={brand} language={language} onLanguage={setLanguage} readOnly={readOnly} onChange={update} onUndo={history.undo} onRedo={history.redo} saveState={saveState} onAdvanced={(tab = 'content') => { setAdvanced(true); setTab(tab); }} review={review} onReviewClose={() => setReview(false)} onFinalPreview={() => setEditImages(false)} onExport={() => setExportOpen(true)} onPublish={() => setPublishOpen(true)} canPublish={!readOnly && !['saving', 'conflict', 'offline', 'error', 'paused'].includes(saveState)} />
      </div>
      <div className={`editor-workspace${!advanced ? ' final-workspace' : ''}`} hidden={editImages && !advanced}>
        {advanced && <div className="edit-panel">
          <div className="language-tabs" aria-label="Idioma do conteúdo" hidden>
            <button className={language === 'pt' ? 'active' : ''} onClick={() => setLanguage('pt')}>
              PORTUGUÊS
            </button>
            <button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>
              ENGLISH
            </button>
            <button className={language === 'es' ? 'active' : ''} onClick={() => setLanguage('es')}>
              ESPAÑOL
            </button>
          </div>
          <div className="editor-tabs">
            <button className={tab === 'design' ? 'active' : ''} onClick={() => setTab('design')}>Fundos</button>
            <button className={tab === 'content' ? 'active' : ''} onClick={() => setTab('content')}>
              Conteúdo
            </button>
            <button
              className={tab === 'planning' ? 'active' : ''}
              onClick={() => setTab('planning')}
            >
              Planejamento
            </button>
            <button className={tab === 'blocks' ? 'active' : ''} onClick={() => setTab('blocks')}>
              Estrutura
            </button>
          </div>
          <div className="editor-fields" inert={readOnly} aria-disabled={readOnly}>
            {tab === 'content' && legacy && (
              <ContentFields campaign={campaign} language={language} onChange={update} saveState={saveState} />
            )}
            {tab === 'content' && !legacy && <>
              <Field label="Assunto" value={campaign.content[language].subject} onChange={e => update({ content: { ...campaign.content, [language]: { ...campaign.content[language], subject: e.target.value } } })} />
              <Field label="Preheader" value={campaign.content[language].preheader} onChange={e => update({ content: { ...campaign.content, [language]: { ...campaign.content[language], preheader: e.target.value } } })} />
              <SectionsEditor sections={sections} language={language} onChange={updateSections} />
            </>}
            {tab === 'design' && <>
              <BackgroundEditor label="Fundo do e-mail" value={design.email} onChange={email => update({ design: { ...design, email } })} />
              <BackgroundEditor label="Fundo do conteúdo" value={design.content} onChange={(content, textColor) => update({ design: { ...design, content, ...(textColor ? { textColor } : {}) } })} />
              <ColorField label="Cor do texto do conteúdo" value={design.textColor} onChange={textColor => update({ design: { ...design, textColor } })} />
            </>}
            {tab === 'planning' && (
              <>
                <section className="form-section">
                  <h3>Planejamento da campanha</h3>
                  <Field
                    label="Nome da campanha"
                    value={campaign.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                  <Field
                    label="Data de disparo"
                    type="date"
                    value={campaign.date}
                    onChange={(e) =>
                      update({
                        date: e.target.value,
                        importIssues: e.target.value
                          ? resolvedIssues('date')
                          : campaign.importIssues,
                      })
                    }
                  />
                  <Select
                    label="Tipo de conteúdo"
                    value={campaign.campaignType}
                    onChange={(e) => {
                      const campaignType = e.target.value as Campaign['campaignType'];
                      update({
                        campaignType,
                        importIssues: resolvedIssues('campaignType'),
                        status: undefined,
                      });
                    }}
                  >
                    {campaignTypes.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </Select>
                  <Field
                    label="Público"
                    value={campaign.audience}
                    onChange={(e) => {
                      const audience = e.target.value;
                      update({
                        audience,
                        importIssues: audience
                          ? resolvedIssues('audience')
                          : campaign.importIssues,
                        status: undefined,
                      });
                    }}
                  />
                  <TextArea
                    label="Objetivo"
                    value={campaign.objective}
                    onChange={(e) => update({ objective: e.target.value })}
                  />
                  <Select
                    label="Idiomas planejados"
                    value={campaign.language}
                    onChange={(e) =>
                      update({
                        language: e.target.value as Campaign['language'],
                        importIssues: resolvedIssues('language'),
                      })
                    }
                  >
                    <option>PT</option>
                    <option>EN</option>
                    <option>ES</option>
                    <option>PT / EN</option>
                    <option>PT / ES</option>
                    <option>EN / ES</option>
                    <option>PT / EN / ES</option>
                  </Select>
                  <TextArea
                    label="Observações internas"
                    value={campaign.notes}
                    onChange={(e) => update({ notes: e.target.value })}
                  />
                </section>
              </>
            )}
            {tab === 'blocks' && <>
              <section className="form-section">
                <h3>Template Granistone</h3>
                <Select label="Template" value={campaign.template} onChange={e => setTemplateChoice(e.target.value as TemplateId)}>
                  {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
                <p className="muted">{getTemplate(campaign.template).description}</p>
                {legacy && <>
                  <AlignmentControl value={campaign.alignment} onChange={alignment => update({ alignment })} />
                  <button className="button" type="button" onClick={() => setTab('content')}>Editar conteúdo original</button>
                  <button className="button" type="button" onClick={() => setConverting(true)}>Usar blocos livres</button>
                </>}
              </section>
              <SectionsEditor sections={sections} language={language} onChange={updateSections} onReorder={legacy ? reorderSection : undefined} />
              {legacy && <details className="legacy-block-controls">
                <summary>Controles da composição original</summary>
                <p className="muted">Oculte ou reorganize os elementos mantendo o layout original.</p>
                {campaign.blocks.map((block, index) => <div className="block-control" key={block.id}>
                  <label><input type="checkbox" checked={block.enabled} onChange={event => update({ blocks: campaign.blocks.map(item => item.id === block.id ? { ...item, enabled: event.target.checked } : item) })} />{blockLabels[block.id]}</label>
                  {getTemplate(campaign.template).reorder && <div>
                    <button className="icon-button" disabled={index === 0} aria-label={`Subir ${blockLabels[block.id]}`} onClick={() => reorder(index, -1)}><ArrowUp size={14} /></button>
                    <button className="icon-button" disabled={index === campaign.blocks.length - 1} aria-label={`Descer ${blockLabels[block.id]}`} onClick={() => reorder(index, 1)}><ArrowDown size={14} /></button>
                  </div>}
                </div>)}
              </details>}
              <button className="text-button" onClick={onSettings}>Configurar marca e rodapé →</button>
            </>}
          </div>
        </div>
        }
        <div className="preview-panel">
          <div className="canvas-mode">
            <div>
              <button onClick={() => { setEditImages(true); setAdvanced(false); }}>Voltar ao canvas</button>
              <button className={!editImages ? 'active' : ''} onClick={() => setEditImages(false)}>HTML final</button>
            </div>
            <span>HTML final, sem controles de edição</span>
          </div>
          <div className="preview-toolbar">
            <div>
              <span className="eyebrow">PREVIEW DO E-MAIL</span>
              <span className="preview-size">{mobile ? '375' : '600'} px</span>
            </div>
            <div className="device-tabs">
              <button
                className={!mobile ? 'active' : ''}
                aria-label="Preview desktop"
                onClick={() => setMobile(false)}
              >
                <Monitor size={16} />
                <span>Desktop</span>
              </button>
              <button
                className={mobile ? 'active' : ''}
                aria-label="Preview mobile"
                onClick={() => setMobile(true)}
              >
                <Smartphone size={16} />
                <span>Mobile</span>
              </button>
            </div>
          </div>
          <div className="preview-stage">
            <div className="mail-envelope">
              <span>Assunto</span>
              <strong>{campaign.content[language].subject || 'Seu assunto aparece aqui'}</strong>
              <small>{campaign.content[language].preheader || 'Preheader do e-mail'}</small>
            </div>
            {previewError ? (
              <p className="alert" role="alert">
                {previewError}
              </p>
            ) : previewSource ? (
              <iframe
                title={`Preview ${mobile ? 'mobile' : 'desktop'} do e-mail`}
                sandbox="allow-same-origin"
                srcDoc={previewSource}
                onLoad={(event) => {
                  const document = event.currentTarget.contentDocument;
                  if (!document) return;
                  recoverPreviewLogo(document.querySelector<HTMLImageElement>('img.email-brand-logo'));
                  document.addEventListener('click', event => event.preventDefault());
                  setLoadedPreview(previewSource);
                }}
                aria-busy={!ready || loadedPreview !== previewSource}
                style={{ width: mobile ? 375 : 600, pointerEvents: ready && loadedPreview === previewSource ? 'auto' : 'none' }}
              />
            ) : (
              <div className="preview-loading">Preparando seu e-mail…</div>
            )}
            <div className="preview-caption">
              {ready ? 'HTML final · Atualizado' : 'Atualizando preview…'}
              <span>{getTemplate(campaign.template).name}</span>
            </div>
          </div>
        </div>
      </div>
      {targetTemplate && templatePreview && <Modal title="Prévia do template" onClose={() => setTemplateChoice(undefined)}>
        <div className="editor-template-preview"><TemplateThumbnail template={targetTemplate.id} label={targetTemplate.label} campaign={templatePreview} brand={brand} language={language} /></div>
        <h3>{targetTemplate.label}</h3>
        <p>{targetTemplate.description}</p>
        <p>Aplicar este template substitui a estrutura atual pelos blocos do modelo. Você pode reverter a troca pelo botão Desfazer.</p>
        <div className="modal-actions">
          <button className="button" onClick={() => setTemplateChoice(undefined)}>Cancelar</button>
          <button className="button primary" disabled={readOnly} onClick={() => {
            update({ ...templatePreview, status: undefined });
            setTemplateChoice(undefined);
          }}>Aplicar template</button>
        </div>
      </Modal>}
      {saveTemplate && <SavedDesignDialog initial={{ kind: 'template', payload: blueprintFromCampaign(campaign) }} onClose={() => setSaveTemplate(false)} onSaved={() => setNotice('Template salvo na biblioteca compartilhada.')} />}
      {converting && <Modal title="Converter em blocos livres" onClose={() => setConverting(false)}><p>A estrutura será reorganizada em seções independentes. Revise a nova composição no preview. O conteúdo original continuará preservado na campanha e no histórico.</p>{conversion.length > 40 && <p className="alert">A conversão geraria {conversion.length} blocos. O limite é de 40.</p>}<div className="modal-actions"><button className="button" onClick={() => setConverting(false)}>Cancelar</button><button className="button primary" disabled={conversion.length > 40} onClick={() => { update({ sections: conversion, templateLayout: undefined }); setConverting(false); setTab('content'); }}>Converter estrutura</button></div></Modal>}
      {publishOpen && <PublishDialog campaign={campaign} brand={brand} language={language} campaignRevision={campaignRevision} saveState={saveState} onChange={update} onClose={() => setPublishOpen(false)} />}
      {translateTarget && <TranslateDialog
        campaign={campaign}
        target={translateTarget}
          onApply={(next, selected) => { update(next); setLanguage(selected); }}
        onClose={() => setTranslateTarget(undefined)}
      />}
      {exportOpen && (
        <ExportDialog
          campaign={campaign}
          language={language}
          brand={brand}
          html={ready ? previewSource : ''}
          htmlError={previewError}
          onClose={() => setExportOpen(false)}
          onExported={() => update({ status: 'Exportado' })}
          onSettings={() => {
            setExportOpen(false);
            onSettings();
          }}
        />
      )}
    </div>
  );
}
