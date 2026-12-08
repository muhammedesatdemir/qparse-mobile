import type { SourcePages } from '../core/parser/types';
import { MAX_KEY_PAGES, MAX_REPAIR_PAGES, MAX_REPAIR_TURNS } from '../config/aiRepair';

export interface PagePick {
  page: number;
  kind: 'questions' | 'answerKey';
}

/** What one repair turn sends, and what is left after it. */
export interface RepairScope {
  /** Everything sent, in the order it is sent. */
  picks: PagePick[];
  /** Question pages this turn covers; they are recorded as repaired when it succeeds. */
  questionPages: number[];
  /** Question pages a following turn can take. */
  nextPages: number;
  /** Question pages no turn will reach. */
  uncoveredPages: number;
}

/**
 * One batch: the answer key goes along every time, the free slots go to the next question pages. A page holding
 * both questions and the key counts as a question page only once all pages before it have had their turn.
 */
function batch(source: SourcePages, pending: number[]) {
  const all = new Set([...pending, ...source.answerKey]);
  const keys = all.size <= MAX_REPAIR_PAGES ? source.answerKey : source.answerKey.slice(0, MAX_KEY_PAGES);
  const others = pending.filter((page) => !keys.includes(page));
  const taken = others.slice(0, MAX_REPAIR_PAGES - keys.length);
  const shared = taken.length === others.length ? pending.filter((page) => keys.includes(page)) : [];
  return { keys, questionPages: [...taken, ...shared] };
}

export const pendingPages = (source: SourcePages, repaired: number[]): number[] =>
  source.questions.filter((page) => !repaired.includes(page));

export function pickRepairPages(source: SourcePages, repaired: number[] = [], turnsUsed = 0): RepairScope {
  const pending = pendingPages(source, repaired);
  const { keys, questionPages } = batch(source, pending);
  const left = pending.filter((page) => !questionPages.includes(page));
  const nextPages = turnsUsed + 1 < MAX_REPAIR_TURNS ? batch(source, left).questionPages.length : 0;
  return {
    picks: [
      ...questionPages.map((page): PagePick => ({ page, kind: 'questions' })),
      ...keys.filter((page) => !questionPages.includes(page)).map((page): PagePick => ({ page, kind: 'answerKey' })),
    ],
    questionPages,
    nextPages,
    uncoveredPages: left.length - nextPages,
  };
}
