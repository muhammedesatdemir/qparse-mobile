/*
 * Layout IR: positioned blocks, detached from the PDF stream order. The quality gate, running header/footer
 * removal and OCR merging work on these; column, line and question stages read the underlying items.
 */
import { dropRotated } from './filters';
import type { RawPage, RawTextItem, TextSource } from './types';

export interface LayoutBlock {
  page: number;
  x: number;
  /** Baseline, PDF user space (larger is higher). */
  y: number;
  width: number;
  height: number;
  /** NFC-normalized, trimmed. */
  text: string;
  fontName?: string;
  source: TextSource;
  /** The item this block was built from. */
  item: RawTextItem;
}

export interface LayoutPage {
  pageNumber: number;
  width: number;
  height: number;
  /** Top to bottom, then left to right. */
  blocks: LayoutBlock[];
}

/** Drops blank and rotated items and puts the rest in a canonical order. */
export function toLayoutPage(page: RawPage): LayoutPage {
  const fallback: TextSource = page.scanned ? 'ocr' : 'pdf';
  const blocks = dropRotated(page.items.filter((item) => item.str.trim() !== ''))
    .map((item): LayoutBlock => ({
      page: page.pageNumber,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      text: item.str.normalize('NFC').trim(),
      fontName: item.fontName,
      source: item.source ?? fallback,
      item,
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  return { pageNumber: page.pageNumber, width: page.width, height: page.height, blocks };
}
