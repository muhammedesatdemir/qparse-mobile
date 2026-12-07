/*
 * Groups unreadable blocks into text runs and bounds each run's area. A broken font usually reports wrong
 * glyph widths too, so a run ends at its column edge or at the next readable item, never at `x + width`.
 */
import { columnSplit } from './columns';
import { PARSER_CONFIG } from './config';
import type { LayoutBlock, LayoutPage } from './layout';
import { groupRows } from './lines';
import type { RawTextItem } from './types';

/** One stretch of unreadable (or missing) text on a line. */
export interface TextRun {
  /** Text layer items to replace; empty when an option marker simply has no text. */
  items: RawTextItem[];
  left: number;
  right: number;
  /** Baseline and height of the line. */
  y: number;
  height: number;
}

const MARKER_RE = /^(?:[A-E]\s*\)|\d{1,3}\s*[.)])$/;
const LABEL_RE = /^[A-E]\s*\)$/;

/** Items that are readable as far as this page knows: not broken and not markers of a broken font. */
function readableBlocks(page: LayoutPage, broken: Set<LayoutBlock>): LayoutBlock[] {
  const badFonts = new Set([...broken].flatMap((b) => b.fontName ?? []));
  return page.blocks.filter((b) => !broken.has(b) && (MARKER_RE.test(b.text) || !badFonts.has(b.fontName ?? '')));
}

/** An option marker ending just left of `block`: the block starts its own text. */
function hasLabel(block: LayoutBlock, readable: LayoutBlock[]): boolean {
  return readable.some((other) => {
    const gap = block.x - (other.x + other.width);
    return LABEL_RE.test(other.text) && Math.abs(other.y - block.y) <= block.height * 0.7 && gap >= -1 && gap <= block.height * 2.5;
  });
}

/** Neighbours of one line and one font that belong to the same stretch, including words that look fine alone. */
function chains(row: LayoutBlock[], readable: LayoutBlock[], split: number): LayoutBlock[][] {
  const result: LayoutBlock[][] = [];
  for (const block of row) {
    const chain = result.find((candidate) => {
      const first = candidate[0] as LayoutBlock;
      const last = candidate[candidate.length - 1] as LayoutBlock;
      const gap = block.x - (last.x + last.width);
      if (block.fontName !== first.fontName || gap > block.height * PARSER_CONFIG.quality.runGapFactor) return false;
      // Overlapping text in the other column is another run, not the continuation of an over-wide one.
      return !(first.x < split && block.x >= split && gap < -block.height);
    });
    if (chain && !hasLabel(block, readable)) chain.push(block);
    else result.push([block]);
  }
  return result;
}

function rightLimit(left: number, y: number, height: number, readable: LayoutBlock[], split: number, pageWidth: number): number {
  const columnEnd = left < split ? split : pageWidth;
  const next = readable.filter((b) => MARKER_RE.test(b.text) && b.x > left && Math.abs(b.y - y) <= height * 0.7).map((b) => b.x);
  return Math.min(columnEnd, ...next);
}

/** Option markers with nothing beside them and no wrapped text below: their text is missing or misplaced. */
function orphanRuns(page: LayoutPage, split: number): TextRun[] {
  const reach = page.width * PARSER_CONFIG.quality.orphanReachFraction;
  return page.blocks.flatMap((label) => {
    if (label.source !== 'pdf' || !LABEL_RE.test(label.text)) return [];
    const near = page.blocks.filter((b) => b !== label && b.x > label.x && b.x < label.x + reach);
    const beside = near.some((b) => Math.abs(b.y - label.y) <= label.height * 0.7);
    const below = near.some(
      (b) => label.y - b.y > 0 && label.y - b.y <= label.height * 1.8 && !/^(?:[A-E]\s*\)|\d{1,3}\s*[.)])/.test(b.text),
    );
    if (beside || below) return [];
    const left = label.x + label.width;
    const right = Math.min(left + reach, left < split ? split : page.width);
    return [{ items: [], left, right, y: label.y, height: label.height }];
  });
}

export function textRuns(page: LayoutPage, broken: Set<LayoutBlock>): TextRun[] {
  const readable = readableBlocks(page, broken);
  const split = columnSplit(readable.map((b) => b.item), page.width, page.height) ?? page.width;
  const readableSet = new Set(readable);
  const suspects = page.blocks.filter((b) => !readableSet.has(b));
  const byItem = new Map(suspects.map((b) => [b.item, b]));
  const runs = groupRows(suspects.map((b) => b.item))
    .flatMap((row) => chains(row.flatMap((item) => byItem.get(item) ?? []), readable, split))
    .filter((chain) => chain.some((b) => broken.has(b)))
    .map((chain): TextRun => {
      const first = chain[0] as LayoutBlock;
      const right = rightLimit(first.x, first.y, first.height, readable, split, page.width);
      return { items: chain.map((b) => b.item), left: first.x, right, y: first.y, height: first.height };
    });
  return [...runs, ...orphanRuns(page, split)];
}
