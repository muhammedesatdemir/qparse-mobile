import { KEY_HEADING_RE, looksLikeKeyGrid } from '../core/parser/answerKey';
import { splitColumns } from '../core/parser/columns';
import { filterPageItems } from '../core/parser/filters';
import { buildLines } from '../core/parser/lines';
import type { ParsedExam, RawPage } from '../core/parser/types';
import type { OcrPageResult } from '../../modules/qslice-ocr';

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

/** One line per page naming the OCR engine and, on key pages, how each reading pass scored. */
export function describeOcrEngines(results: OcrPageResult[]): string[] {
  return results.map((result) => `page ${result.pageNumber}: ${result.engine?.trim() || 'engine=unknown'}`);
}

const KEY_DUMP_CHARS = 600;

/** Pages that look like an answer key, dumped as text rows so a mismatch can be diagnosed from the log. */
export function describeKeyPages(pages: RawPage[]): string[] {
  return pages
    .filter((page) => page.items.some((item) => KEY_HEADING_RE.test(item.str.trim())) || looksLikeKeyGrid(page.items))
    .map((page) => `key page ${page.pageNumber}: ${buildLines(page.items).join(' | ').slice(0, KEY_DUMP_CHARS)}`);
}

/** Final summary line after parsing; lists the numbers of scored questions that still have no answer. */
export function describeParsed(exam: ParsedExam): string {
  const answers = exam.questions.filter((question) => question.correctOption !== null).length;
  const missing = exam.questions.filter((q) => q.correctOption === null && !q.isCancelled).map((q) => q.number);
  const summary = `parsed: questions=${exam.questions.length}, answers=${answers}`;
  return missing.length > 0 ? `${summary}, missing=${missing.join(',')}` : summary;
}
