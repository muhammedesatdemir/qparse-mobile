/*
 * Running headers and footers (titles, legal notices, term stamps, page numbers) found statistically:
 * the same text at the same height in the top or bottom band of two or more pages.
 */
import { KEY_HEADING_RE } from './answerKey';
import { PARSER_CONFIG } from './config';
import type { LayoutBlock, LayoutPage } from './layout';
import { groupRows } from './lines';

interface Segment {
  blocks: LayoutBlock[];
  page: number;
  key: string;
  /** Baseline as a fraction of page height. */
  y: number;
  /** Left edge and center as fractions of page width. */
  left: number;
  center: number;
}

/** Text that repeats legitimately and must survive: question and option starts, key cells and key headings. */
function isProtected(text: string): boolean {
  return (
    /^\d{1,3}\s*[.)]\s+\S/.test(text) ||
    /^[A-E]\s*\)/.test(text) ||
    /^(?:[A-E](?:\s+|$))+$/.test(text) ||
    /^(?:\d{1,3}\s+)+\d{1,3}$/.test(text) ||
    KEY_HEADING_RE.test(text) ||
    PARSER_CONFIG.footerKeepPattern.test(text)
  );
}

/** One row split wherever a wide gap separates unrelated texts (e.g. a stamp left, a booklet letter right). */
function splitRow(row: LayoutBlock[]): LayoutBlock[][] {
  const parts: LayoutBlock[][] = [];
  let end = 0;
  for (const block of row) {
    const part = parts[parts.length - 1];
    if (part && block.x - end <= block.height * PARSER_CONFIG.segmentGapFactor) part.push(block);
    else parts.push([block]);
    end = block.x + block.width;
  }
  return parts;
}

function edgeSegments(page: LayoutPage, pageIndex: number): Segment[] {
  const margin = page.height * PARSER_CONFIG.runningBandFraction;
  const edge = page.blocks.filter((b) => b.y <= margin || b.y >= page.height - margin);
  const byItem = new Map(edge.map((b) => [b.item, b]));
  return groupRows(edge.map((b) => b.item))
    .flatMap((row) => splitRow(row.flatMap((item) => byItem.get(item) ?? [])))
    .flatMap((blocks): Segment[] => {
      const first = blocks[0];
      const last = blocks[blocks.length - 1];
      if (!first || !last) return [];
      const text = blocks.map((b) => b.text).join(' ');
      if (isProtected(text)) return [];
      return [{
        blocks,
        page: pageIndex,
        key: text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ''),
        y: first.y / page.height,
        left: first.x / page.width,
        center: (first.x + last.x + last.width) / 2 / page.width,
      }];
    });
}

function repeats(a: Segment, b: Segment): boolean {
  const { runningYTolerance, runningXTolerance } = PARSER_CONFIG;
  return (
    a.page !== b.page &&
    a.key === b.key &&
    Math.abs(a.y - b.y) <= runningYTolerance &&
    (Math.abs(a.left - b.left) <= runningXTolerance || Math.abs(a.center - b.center) <= runningXTolerance)
  );
}

/** Removes running headers and footers. A single page has nothing to compare, so it comes back unchanged. */
export function removeRunningText(pages: LayoutPage[]): LayoutPage[] {
  if (pages.length < 2) return pages;
  const segments = pages.flatMap(edgeSegments);
  const dropped = new Set(
    segments.filter((a) => segments.some((b) => repeats(a, b))).flatMap((segment) => segment.blocks),
  );
  return pages.map((page) => ({ ...page, blocks: page.blocks.filter((b) => !dropped.has(b)) }));
}
