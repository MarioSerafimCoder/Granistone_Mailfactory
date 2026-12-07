import type { Campaign, Language } from '@/types/campaign';
import type { EmailPublication } from '@/types/online';
import { languageStates, reconcileLanguageState } from '@/campaigns/model';
import { publicationSignature } from './publication-signature';

type PublicationStatus = Pick<EmailPublication, 'language' | 'sourceSignature' | 'publishedAt'>;
// Publications are immutable evidence of completion. Status changes alone do not
// invalidate them; compare the actual content and design for each language.
export function applyPublicationStatus(campaign: Campaign, publications: PublicationStatus[]): Campaign {
  const state = languageStates(campaign);
  let changed = false;
  for (const language of ['pt', 'en', 'es'] as Language[]) {
    const publication = publications.find(item => item.language === language);
    if (!publication) continue;
    let current = false;
    if (publication.sourceSignature) {
      try {
        const { brand } = JSON.parse(publication.sourceSignature);
        current = publicationSignature({ campaign, language, brand }) === publication.sourceSignature;
      } catch { /* Invalid historical evidence cannot complete a campaign. */ }
    } else {
      current = Date.parse(publication.publishedAt) >= Date.parse(state[language].updatedAt);
    }
    const status = current ? 'Concluído' : state[language].status === 'Concluído' ? 'Em produção' : state[language].status;
    if (status !== state[language].status) {
      changed = true;
      state[language] = { ...state[language], status };
    }
  }
  return changed ? reconcileLanguageState(campaign, { ...campaign, languageState: state }) : campaign;
}
