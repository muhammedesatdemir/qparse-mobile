import { splitColumns } from '../core/parser/columns';
import { filterPageItems } from '../core/parser/filters';
import { buildLines } from '../core/parser/lines';
import type { ParsedExam, RawPage } from '../core/parser/types';

/** One short line per scanned page: how many OCR items arrived, how many survived filtering, and the layout found. */
export function describeOcrPages(pages: RawPage[]): string[] {
  return pages.map((page) => {
    const kept = filterPageItems(page);
    const groups = splitColumns(kept, page.width, page.height);
    const lines = groups.reduce((sum, group) => sum + buildLines(group).length, 0);
    const columns = groups.length > 1 ? 'double' : 'single';
    return `page ${page.pageNumber}: ocrItems=${page.items.length}, kept=${kept.length}, columns=${columns}, lines=${lines}`;
  });
}

/** Final summary line after parsing. */
export function describeParsed(exam: ParsedExam): string {
  const answers = exam.questions.filter((question) => question.correctOption !== null).length;
  return `parsed: questions=${exam.questions.length}, answers=${answers}`;
}
