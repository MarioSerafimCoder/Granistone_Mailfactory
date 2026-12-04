'use client';
import { useEffect, useState } from 'react';
import { createCampaign } from '@/campaigns/model';
import { templateContent } from '@/templates/starter';
import { defaultBrand } from '@/data/brand';
import type { BrandSettings, Campaign, Language, TemplateId } from '@/types/campaign';
import { renderEmail } from '@/export/render';

export default function TemplateThumbnail({ template, label, campaign, brand = defaultBrand, language = 'pt' }: {
  template: TemplateId; label: string; campaign?: Campaign; brand?: BrandSettings; language?: Language;
}) {
  const [html, setHtml] = useState('');
  useEffect(() => {
    let cancelled = false;
    const sample = campaign ?? createCampaign({ template, content: templateContent(template, label) });
    renderEmail(sample, language, brand, true)
      .then((editorHtml) => {
        if (!cancelled) setHtml(editorHtml);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [brand, campaign, label, language, template]);
  return <div className="template-live-preview" aria-hidden="true">
    {html ? <iframe title={`Miniatura ${label}`} tabIndex={-1} sandbox="" srcDoc={html} scrolling="no" />
      : <div className="template-loading">{label}<small>Preparando layout…</small></div>}
  </div>;
}
