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
 * Fallback when no strip is completely empty: a stray item (often a mis-measured glyph run) must not merge two
 * columns, so a strip crossed by very few items still counts if both sides are well filled.
 */
function findLooseGutter(items: RawTextItem[], pageWidth: number): Gutter | null {
  const { gutterBand, minGutterFraction, maxGutterCrossShare, minColumnShare, minItemsForLooseGutter } = PARSER_CONFIG;
  if (items.length < minItemsForLooseGutter) return null;
  const width = pageWidth * minGutterFraction;
  const allowed = Math.max(1, Math.floor(items.length * maxGutterCrossShare));
  const side = items.length * minColumnShare;
  let best: Gutter | null = null;
  let fewest = allowed + 1;

  for (let start = pageWidth * gutterBand.min; start + width <= pageWidth * gutterBand.max; start += width / 4) {
    const end = start + width;
    const crossing = items.filter((item) => item.x < end && item.x + item.width > start).length;
    if (crossing >= fewest) continue;
    const left = items.filter((item) => item.x + item.width <= start).length;
    const right = items.filter((item) => item.x >= end).length;
    if (left < side || right < side) continue;
    best = { start, end };
    fewest = crossing;
  }
  return best;
}

/** Items whose baseline lies in the top or bottom `edgeZoneFraction` of the page. */
function isInEdgeZone(pageHeight: number): (item: RawTextItem) => boolean {
  const margin = pageHeight * PARSER_CONFIG.edgeZoneFraction;
  return (item) => item.y <= margin || item.y >= pageHeight - margin;
}

/** X position separating two columns, or `null` for a single column. */
export function columnSplit(items: RawTextItem[], pageWidth: number, pageHeight: number): number | null {
  const edge = isInEdgeZone(pageHeight);
  const inner = items.filter((item) => item.width <= pageWidth * PARSER_CONFIG.wideItemFraction && !edge(item));
  const gutter = findGutter(inner, pageWidth) ?? findLooseGutter(inner, pageWidth);
  return gutter ? (gutter.start + gutter.end) / 2 : null;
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
  const inner = narrow.filter((item) => !edge(item));
  const gutter = findGutter(inner, pageWidth) ?? findLooseGutter(inner, pageWidth);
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
