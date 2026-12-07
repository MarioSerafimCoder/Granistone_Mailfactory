import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign, editCampaign, languageStates } from '../campaigns/model';
import { applyPublicationStatus } from '../lib/publication-status';
import { publicationSignature } from '../lib/publication-signature';
import { defaultBrand } from '../data/brand';
import { isCampaign } from '../lib/storage';

const published = (campaign: ReturnType<typeof createCampaign>, language: 'pt' | 'en' | 'es' = 'pt') => ({ language,
  sourceSignature: publicationSignature({ campaign, language, brand: defaultBrand }), publishedAt: new Date().toISOString() });

test('publication completes only its language and aggregates completion after all planned languages publish', () => {
  const campaign = createCampaign({ language: 'PT / EN' });
  const pt = published(campaign), en = published(campaign, 'en');
  const partial = applyPublicationStatus(campaign, [pt]);
  assert.equal(partial.languageState?.pt.status, 'Concluído');
  assert.equal(partial.languageState?.en.status, languageStates(campaign).en.status);
  assert.notEqual(partial.status, 'Concluído');
  const completed = applyPublicationStatus(partial, [pt, en]);
  assert.equal(completed.status, 'Concluído');
  assert.equal(isCampaign(completed), true);
  assert.equal(applyPublicationStatus(completed, [pt, en]), completed);
  assert.notEqual(languageStates(campaign).pt.status, 'Concluído', 'do not mutate the original');
});

test('published links backfill old statuses, while edits reopen only the affected language', () => {
  const campaign = createCampaign({ language: 'PT / EN' });
  const publications = [published(campaign), published(campaign, 'en')];
  const complete = applyPublicationStatus(campaign, publications);
  const edited = editCampaign(complete, { content: { ...complete.content, pt: { ...complete.content.pt, headline: 'Novo título' } } });
  assert.equal(edited.languageState?.pt.status, 'Em produção');
  assert.equal(edited.languageState?.en.status, 'Concluído');
  assert.equal(applyPublicationStatus(edited, publications).languageState?.pt.status, 'Em produção');
  const metadata = editCampaign(complete, { audience: 'Outra segmentação' });
  assert.equal(applyPublicationStatus(metadata, publications).status, 'Concluído');
  const changedDesign = editCampaign(complete, { alignment: complete.alignment === 'left' ? 'right' : 'left' });
  assert.equal(changedDesign.languageState?.pt.status, 'Em produção');
  assert.equal(changedDesign.languageState?.en.status, 'Em produção');
});

test('no publication or invalid historical evidence never completes a campaign', () => {
  const campaign = createCampaign();
  assert.equal(applyPublicationStatus(campaign, []), campaign);
  assert.equal(applyPublicationStatus(campaign, [{ ...published(campaign), sourceSignature: 'invalid' }]), campaign);
});
