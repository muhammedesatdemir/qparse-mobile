import type { SourcePages } from '../core/parser/types';
import { MAX_KEY_PAGES, MAX_REPAIR_PAGES } from '../config/aiRepair';

export interface PagePick {
  page: number;
  kind: 'questions' | 'answerKey';
}

/**
 * The pages sent for repair: the booklet's question pages in order, then answer key pages that hold no
 * questions. The key is never squeezed out; a long booklet loses its last question pages instead.
 */
export function pickRepairPages(source: SourcePages): { picks: PagePick[]; truncated: boolean } {
  const keyOnly = source.answerKey.filter((page) => !source.questions.includes(page)).slice(0, MAX_KEY_PAGES);
  const questions = source.questions.slice(0, MAX_REPAIR_PAGES - keyOnly.length);
  return {
    picks: [
      ...questions.map((page): PagePick => ({ page, kind: 'questions' })),
      ...keyOnly.map((page): PagePick => ({ page, kind: 'answerKey' })),
    ],
    truncated: questions.length < source.questions.length,
  };
}
