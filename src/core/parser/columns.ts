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

/** Items whose baseline lies in the top or bottom `edgeZoneFraction` of the page. */
function isInEdgeZone(pageHeight: number): (item: RawTextItem) => boolean {
  const margin = pageHeight * PARSER_CONFIG.edgeZoneFraction;
  return (item) => item.y <= margin || item.y >= pageHeight - margin;
}

/**
 * Returns item groups in reading order: full-width items above the columns,
 * the left column, the right column, then remaining full-width items.
 * Pages without a clear gutter come back as a single group.
 */
export function splitColumns(items: RawTextItem[], pageWidth: number, pageHeight?: number): RawTextItem[][] {
  if (items.length === 0) return [];

  const maxNarrow = pageWidth * PARSER_CONFIG.wideItemFraction;
  const edge = pageHeight === undefined ? () => false : isInEdgeZone(pageHeight);
  const narrow = items.filter((item) => item.width <= maxNarrow);
  // Titles and legal notices often run across the middle; they must not hide the gutter between the columns.
  const gutter = findGutter(narrow.filter((item) => !edge(item)), pageWidth);
  if (!gutter) return [items];

  const middle = (gutter.start + gutter.end) / 2;
  // A title or notice that crosses the gutter is full-width text, not part of either column.
  const crossesGutter = (item: RawTextItem): boolean => edge(item) && item.x < gutter.start && item.x + item.width > gutter.end;
  const columnItems = narrow.filter((item) => !crossesGutter(item));
  const left = columnItems.filter((item) => item.x < middle);
  const right = columnItems.filter((item) => item.x >= middle);
  const min = PARSER_CONFIG.minItemsPerColumn;
  if (left.length < min || right.length < min) return [items];

  const wide = items.filter((item) => item.width > maxNarrow || crossesGutter(item));
  const columnTop = Math.max(...columnItems.map((item) => item.y));
  const above = wide.filter((item) => item.y > columnTop);
  const below = wide.filter((item) => item.y <= columnTop);

  return [above, left, right, below].filter((group) => group.length > 0);
}
