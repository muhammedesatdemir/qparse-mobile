/** Scans of at most this many pages default to the whole document. */
export const SMALL_SCAN_PAGES = 6;
/** Suggested chunk for larger scans, and the size of each quick-pick chip. */
export const SCAN_CHUNK_PAGES = 4;
/** Chips shown besides "All pages", so a huge PDF does not produce a wall of chips. */
const MAX_CHUNK_CHIPS = 6;

export interface PageSpan {
  start: number;
  end: number;
}

/** Small scans start right away with every page; only larger PDFs ask which pages to read. */
export const shouldAskForRange = (pageCount: number): boolean => pageCount > SMALL_SCAN_PAGES;

/** Starting selection: the whole PDF when small, otherwise the first chunk. */
export function defaultSpan(pageCount: number): PageSpan {
  return { start: 1, end: pageCount <= SMALL_SCAN_PAGES ? pageCount : SCAN_CHUNK_PAGES };
}

/** Quick-pick ranges for large PDFs: `1-4`, `5-8`, ... (empty for small ones, which just scan everything). */
export function chunkSpans(pageCount: number): PageSpan[] {
  if (pageCount <= SMALL_SCAN_PAGES) return [];
  const spans: PageSpan[] = [];
  for (let start = 1; start <= pageCount && spans.length < MAX_CHUNK_CHIPS; start += SCAN_CHUNK_PAGES) {
    spans.push({ start, end: Math.min(start + SCAN_CHUNK_PAGES - 1, pageCount) });
  }
  return spans;
}

/** Parses the two text boxes; `null` unless both are whole numbers with 1 <= start <= end <= pageCount. */
export function parseSpan(start: string, end: string, pageCount: number): PageSpan | null {
  if (!/^\d{1,5}$/.test(start.trim()) || !/^\d{1,5}$/.test(end.trim())) return null;
  const from = Number(start);
  const to = Number(end);
  return from >= 1 && from <= to && to <= pageCount ? { start: from, end: to } : null;
}
