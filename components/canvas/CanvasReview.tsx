'use client';
import type { BrandSettings, Campaign, Language } from '@/types/campaign';
import type { PreflightCheck } from '@/types/online';
import { languages } from '@/campaigns/model';
import { contentChecks } from '@/export/preflight';
import { prepareCampaignImages } from '@/lib/prepare-email';
import { Modal } from '../ui';

const envelopeFields: Record<string, string> = { subject: 'Assunto', preheader: 'Preheader' };
const legacyLabels: Record<string, string> = {
  headline: 'Título', body: 'Texto editorial', cta: 'Texto do botão', article: 'Título do artigo',
};
export const reviewImage = (id: string) => id.startsWith('hero.') ? 'heroImage' : id.startsWith('application.') ? 'applicationImage' : undefined;
export const reviewFieldLabel = (id: string) => envelopeFields[id] ?? legacyLabels[id];
const brandIds = new Set(['logo', 'marca', 'Facebook', 'Instagram', 'Site', 'WhatsApp']);

export default function CanvasReview({ campaign, brand, canPublish, onClose, onPreview, onExport, onPublish, onLocate, onSettings }: {
  campaign: Campaign; brand: BrandSettings; canPublish: boolean;
  onClose: () => void; onPreview: () => void; onExport: () => void; onPublish: () => void; onSettings: () => void;
  onLocate: (language: Language, check: PreflightCheck) => void;
}) {
  const prepared = prepareCampaignImages(campaign, brand.assetBaseUrl);
  const planned = languages(campaign);
  return <Modal title="Revisar e publicar" onClose={onClose} wide>
    <p>Verifique as pendências por idioma. A preparação da publicação completa descrições e endereços da marca e hospeda imagens locais.</p>
    {planned.map(language => {
      const checks = contentChecks(prepared, language, brand).filter(check => check.severity !== 'pass');
      const errors = checks.filter(check => check.severity === 'error').length;
      const warnings = checks.length - errors;
      return <section key={language} className="canvas-review-language">
        <h3>{language.toUpperCase()} <span>{checks.length ? [errors + (errors === 1 ? ' erro' : ' erros'), warnings + (warnings === 1 ? ' aviso' : ' avisos')].join(' · ') : 'Sem pendências'}</span></h3>
        {checks.map(check => <p key={check.id} className={check.severity === 'error' ? 'alert' : 'muted'}>
          {check.message}{' '}
          {brandIds.has(check.id) ? <button className="text-button" onClick={() => { onClose(); onSettings(); }}>Abrir Marca e rodapé</button>
            : (check.sectionId || check.field === 'background' || check.field === 'composition' || reviewFieldLabel(check.id) || reviewImage(check.id)) &&
              <button className="text-button" onClick={() => onLocate(language, check)}>{check.field === 'composition' ? 'Adicionar bloco' : 'Localizar no e-mail'}</button>}
        </p>)}
      </section>;
    })}
    {!planned.length && <p>Nenhum idioma está incluído no planejamento da campanha.</p>}
    <div className="review-actions">
      <button className="button" onClick={onClose}>Voltar à composição</button>
      <button className="button" onClick={() => { onClose(); onPreview(); }}>Ver HTML final</button>
      <button className="button" onClick={() => { onClose(); onExport(); }}>Exportar HTML</button>
      <button className="button primary" disabled={!canPublish} onClick={() => { onClose(); onPublish(); }}>Preparar publicação</button>
    </div>
  </Modal>;
}
