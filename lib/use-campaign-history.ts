'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Campaign, Language } from '@/types/campaign';
import { editCampaign } from '@/campaigns/model';
import { sameCampaignContent, historyOf, mergeCampaignPatch, rebaseHostedImages, recordHistory, stepHistory } from './canvas-model';

export function useCampaignHistory(campaign: Campaign, language: Language, readOnly: boolean, onChange: (c: Campaign) => void) {
  const history = useRef(historyOf(campaign));
  const current = useRef(campaign);
  const [available, setAvailable] = useState({ undo: false, redo: false, campaign, version: 0 });
  useLayoutEffect(() => {
    let cancelled = false;
    const publishAvailability = (reset: boolean) => {
      const next = { undo: !!history.current.past.length, redo: !!history.current.future.length, campaign };
      queueMicrotask(() => { if (!cancelled) setAvailable(previous => ({ ...next, version: previous.version + Number(reset) })); });
    };
    // A remote revision or a restored shared version starts a new local history.
    if (readOnly) { history.current = historyOf(campaign); publishAvailability(true); }
    else if (!sameCampaignContent(campaign, current.current)) {
      const rebased = rebaseHostedImages(history.current, current.current, campaign);
      history.current = rebased ?? historyOf(campaign);
      // Normalization is an external update, not a user history operation.
      publishAvailability(!rebased);
    }
    current.current = campaign;
    return () => { cancelled = true; };
  }, [campaign, readOnly]);
  const change = (patch: Partial<Campaign>, group?: string) => {
    if (readOnly) return;
    const next = editCampaign(current.current, mergeCampaignPatch(campaign, current.current, patch), language);
    history.current = recordHistory({ ...history.current, present: current.current }, next, group);
    current.current = next; onChange(next); setAvailable(previous => ({ undo: !!history.current.past.length, redo: false, campaign: next, version: previous.version + 1 }));
  };
  const step = (redo = false) => {
    if (readOnly) return;
    const next = stepHistory(history.current, redo);
    if (next === history.current) return;
    // Restoring content never restores stale approval or publication status.
    // A snapshot can omit optional fields introduced by the edit being undone
    // (sections after conversion, richFields after formatting, design, etc.).
    // Clear those fields explicitly: spreading a snapshot alone keeps them.
    const removed = Object.fromEntries(Object.keys(current.current).filter(key => !Object.hasOwn(next.present, key)).map(key => [key, undefined]));
    const restored = editCampaign(current.current, { ...removed, ...next.present, status: undefined, languageState: current.current.languageState });
    history.current = { ...next, present: restored }; current.current = restored;
    onChange(restored); setAvailable(previous => ({ undo: !!next.past.length, redo: !!next.future.length, campaign: restored, version: previous.version + 1 }));
  };
  const valid = !readOnly && sameCampaignContent(available.campaign, campaign);
  return { version: available.version, change, undo: () => step(), redo: () => step(true), canUndo: valid && available.undo, canRedo: valid && available.redo };
}
