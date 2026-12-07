/*
 * Item-level OCR replacement: OCR text is used only for unreadable runs. Readable text layer items are never
 * removed or rewritten, whatever the OCR result says about them.
 */
import { isUpright } from './filters';
import type { PageDefects } from './quality';
import type { TextRun } from './runs';
import type { RawPage, RawTextItem } from './types';

const middle = (y: number, height: number): number => y + height * 0.35;

/** An OCR line of the run's own text row: it may start with the option marker, but not far left of the run. */
function belongsTo(line: RawTextItem, run: TextRun): boolean {
  // Diagonal watermarks come back tilted or as very tall boxes.
  if (!isUpright(line) || line.height > run.height * 2.5) return false;
  const sameRow = Math.abs(middle(line.y, line.height) - middle(run.y, run.height)) <= run.height * 0.6;
  const overlaps = line.x < run.right && line.x + line.width > run.left;
  return sameRow && overlaps && line.x >= run.left - run.height * 3.5 && line.x + line.width / 2 <= run.right;
}

/** The text layer already has the marker, so the one OCR read in front of the text is cut off. */
function withoutMarker(line: RawTextItem, run: TextRun): string {
  const text = line.str.trim();
  const startsAtMarker = line.x < run.left - run.height * 0.8;
  return text.replace(startsAtMarker ? /^\S{0,2}?[A-Ea-e]\s*[).\]:]?(?:\s+|$)|^[A-E]\)\s*/ : /^[A-E]\s*\)\s*/, '').trim();
}

function replacement(run: TextRun, lines: RawTextItem[]): RawTextItem | null {
  const ordered = [...lines].sort((a, b) => a.x - b.x);
  const str = ordered.map((line) => withoutMarker(line, run)).filter((text) => text !== '').join(' ');
  if (str === '') return null;
  const end = Math.min(run.right, Math.max(...ordered.map((line) => line.x + line.width)));
  const { left: x, y, height } = run;
  return { str, x, y, width: Math.max(1, end - x), height, transform: [height, 0, 0, height, x, y], source: 'ocr' };
}

/** `ocr` must use the same page coordinates. A run that OCR did not read keeps its original items. */
export function mergeOcr(page: RawPage, ocr: RawPage, defects: PageDefects): RawPage {
  const used = new Set<RawTextItem>();
  const dropped = new Set<RawTextItem>();
  const added: RawTextItem[] = [];
  for (const run of defects.runs) {
    const lines = ocr.items.filter((line) => !used.has(line) && belongsTo(line, run));
    const item = lines.length > 0 ? replacement(run, lines) : null;
    if (!item) continue;
    lines.forEach((line) => used.add(line));
    run.items.forEach((old) => dropped.add(old));
    added.push(item);
  }
  if (added.length === 0) return page;
  return { ...page, items: [...page.items.filter((item) => !dropped.has(item)), ...added] };
}
