import { PARSER_CONFIG } from './config';
import type { RawTextItem } from './types';

/** Groups items into rows (top to bottom) by baseline; each row is sorted left to right. */
export function groupRows(items: RawTextItem[]): RawTextItem[][] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: RawTextItem[][] = [];
  let rowY = 0;

  for (const item of sorted) {
    const row = rows[rows.length - 1];
    const tolerance = Math.max(1, item.height * PARSER_CONFIG.lineToleranceFactor);
    if (row && rowY - item.y <= tolerance) {
      row.push(item);
    } else {
      rows.push([item]);
      rowY = item.y;
    }
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

function joinRow(row: RawTextItem[]): string {
  let text = '';
  let prev: RawTextItem | undefined;

  for (const item of row) {
    if (prev) {
      const gap = item.x - (prev.x + prev.width);
      const hasSpace = /\s$/.test(prev.str) || /^\s/.test(item.str);
      if (!hasSpace && gap > item.height * PARSER_CONFIG.wordGapFactor) text += ' ';
    }
    text += item.str;
    prev = item;
  }
  // NFC keeps composed Turkish letters (e.g. "İ") stable when a PDF stores them decomposed.
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Builds plain text lines (top to bottom) from items that share one reading flow. */
export function buildLines(items: RawTextItem[]): string[] {
  return groupRows(items)
    .map(joinRow)
    .filter((line) => line !== '');
}
