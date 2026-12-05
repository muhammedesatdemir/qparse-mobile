import { PARSER_CONFIG } from './config';
import type { RawTextItem } from './types';

interface Gutter {
  start: number;
  end: number;
}

/**
 * Finds the widest empty vertical strip near the page's middle axis
 * (an XY-Cut style projection of item X-extents). Full-width items are ignored.
 */
function findGutter(items: RawTextItem[], pageWidth: number): Gutter | null {
  const { gutterBand, minGutterFraction } = PARSER_CONFIG;
  const minGap = pageWidth * minGutterFraction;
  const lo = pageWidth * gutterBand.min;
  const hi = pageWidth * gutterBand.max;

  const sorted = [...items].sort((a, b) => a.x - b.x);
  let best: Gutter | null = null;
  let reach = Number.NEGATIVE_INFINITY;

  for (const item of sorted) {
    if (reach !== Number.NEGATIVE_INFINITY && item.x - reach >= minGap) {
      const center = (reach + item.x) / 2;
      const isWider = !best || item.x - reach > best.end - best.start;
      if (center >= lo && center <= hi && isWider) best = { start: reach, end: item.x };
    }
    reach = Math.max(reach, item.x + item.width);
  }
  return best;
}

/**
 * Returns item groups in reading order: full-width items above the columns,
 * the left column, the right column, then remaining full-width items.
 * Pages without a clear gutter come back as a single group.
 */
export function splitColumns(items: RawTextItem[], pageWidth: number): RawTextItem[][] {
  if (items.length === 0) return [];

  const maxNarrow = pageWidth * PARSER_CONFIG.wideItemFraction;
  const narrow = items.filter((item) => item.width <= maxNarrow);
  const gutter = findGutter(narrow, pageWidth);
  if (!gutter) return [items];

  const middle = (gutter.start + gutter.end) / 2;
  const left = narrow.filter((item) => item.x < middle);
  const right = narrow.filter((item) => item.x >= middle);
  const min = PARSER_CONFIG.minItemsPerColumn;
  if (left.length < min || right.length < min) return [items];

  const wide = items.filter((item) => item.width > maxNarrow);
  const columnTop = Math.max(...narrow.map((item) => item.y));
  const above = wide.filter((item) => item.y > columnTop);
  const below = wide.filter((item) => item.y <= columnTop);

  return [above, left, right, below].filter((group) => group.length > 0);
}
