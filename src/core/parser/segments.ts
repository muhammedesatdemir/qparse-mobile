/*
 * Booklet segmenter. Multi-booklet documents (A/B/C/D) restart numbering at 1; every restart opens a new
 * segment so booklets never mix. Answer keys are grouped separately (`keyGroups.ts`).
 */
import { PARSER_CONFIG } from './config';
import { QUESTION_RE, startsRealQuestion } from './markers';

/**
 * `pages` holds the reading-order lines of each page. When a restart is the first numbered question of its page,
 * the whole page (title included) opens the new segment.
 */
export function splitBooklets(pages: string[][]): string[][] {
  let current: string[] = [];
  const segments: string[][] = [current];
  let highest = 0;

  for (const lines of pages) {
    let pageStart = current.length;
    let numberedOnPage = false;
    lines.forEach((line, i) => {
      const number = Number(QUESTION_RE.exec(line)?.[1] ?? 0);
      if (number > 0 && startsRealQuestion(lines, i, number, true)) {
        if (number === 1 && highest >= PARSER_CONFIG.minBookletQuestions) {
          current = numberedOnPage ? [] : current.splice(pageStart);
          segments.push(current);
          highest = 0;
          pageStart = 0;
        }
        highest = Math.max(highest, number);
        numberedOnPage = true;
      }
      current.push(line);
    });
  }
  return segments;
}
