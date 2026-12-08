import type { SourcePages } from '../core/parser/types';
import { MAX_KEY_PAGES, MAX_REPAIR_PAGES } from '../config/aiRepair';

export interface PagePick {
  page: number;
  kind: 'questions' | 'answerKey';
}

export interface RepairScope {
  picks: PagePick[];
  /** Pages of the booklet and its answer key together. */
  totalPages: number;
  /** Question pages sent. */
  questionPages: number;
  /** Question pages left out because of the page limit; 0 when everything is sent. */
  skippedPages: number;
  hasKey: boolean;
}

/**
 * The pages sent for repair, in order. When they do not all fit, the answer key is kept (also one printed on the
 * last question page) and the last question pages are left out.
 */
export function pickRepairPages(source: SourcePages): RepairScope {
  const totalPages = new Set([...source.questions, ...source.answerKey]).size;
  const fits = totalPages <= MAX_REPAIR_PAGES;
  const keys = fits ? source.answerKey.filter((page) => !source.questions.includes(page)) : source.answerKey.slice(0, MAX_KEY_PAGES);
  const questions = fits ? source.questions : source.questions.filter((page) => !keys.includes(page)).slice(0, MAX_REPAIR_PAGES - keys.length);
  const picks = [
    ...questions.map((page): PagePick => ({ page, kind: 'questions' })),
    ...keys.map((page): PagePick => ({ page, kind: 'answerKey' })),
  ];
  const sent = new Set(picks.map((pick) => pick.page));
  return {
    picks,
    totalPages,
    questionPages: questions.length,
    skippedPages: source.questions.filter((page) => !sent.has(page)).length,
    hasKey: source.answerKey.some((page) => sent.has(page)),
  };
}
