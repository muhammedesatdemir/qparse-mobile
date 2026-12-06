import type { RawPage, RawTextItem } from '../core/parser/types';

/** A text item exactly as pdf.js `getTextContent()` returns it (only the fields we use). */
export interface PdfJsTextItem {
  str: string;
  /** Text matrix `[a, b, c, d, e, f]` in PDF user space (origin bottom-left, y up). */
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
  hasEOL?: boolean;
}

/** One page as the WebView bridge reports it: `getViewport({ scale: 1 })` plus text items. */
export interface PdfJsPage {
  pageNumber: number;
  viewport: {
    width: number;
    height: number;
    /** pdf.js viewport matrix: user space -> y-down device space, includes page /Rotate and origin. */
    transform: number[];
  };
  items: PdfJsTextItem[];
}

export type PdfErrorCode = 'invalid' | 'password' | 'no-text' | 'timeout' | 'file-too-large' | 'unknown';

export class PdfExtractionError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = 'PdfExtractionError';
    this.code = code;
  }
}

/** Multiplies two PDF matrices (`a` applied first, like pdf.js `Util.transform`). */
function multiply(a: number[], b: number[]): number[] {
  const [a0 = 1, a1 = 0, a2 = 0, a3 = 1, a4 = 0, a5 = 0] = a;
  const [b0 = 1, b1 = 0, b2 = 0, b3 = 1, b4 = 0, b5 = 0] = b;
  return [
    a0 * b0 + a2 * b1,
    a1 * b0 + a3 * b1,
    a0 * b2 + a2 * b3,
    a1 * b2 + a3 * b3,
    a0 * b4 + a2 * b5 + a4,
    a1 * b4 + a3 * b5 + a5,
  ];
}

const isFiniteList = (values: number[]): boolean => values.every(Number.isFinite);

/**
 * Maps a pdf.js item into the parser's coordinate space: origin bottom-left, y up,
 * relative to the visible page box, with page rotation applied (upright text has b = c = 0).
 * Returns null for malformed items.
 */
function toRawItem(item: PdfJsTextItem, viewport: PdfJsPage['viewport']): RawTextItem | null {
  const { transform } = item;
  if (typeof item.str !== 'string' || transform.length < 6 || !isFiniteList(transform)) return null;
  if (!Number.isFinite(item.width) || !Number.isFinite(item.height)) return null;

  // Device space is y-down. Undo that flip: negate the second matrix row and mirror y.
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = multiply(viewport.transform, transform);
  const x = e;
  const y = viewport.height - f;
  return {
    str: item.str,
    x,
    y,
    width: item.width,
    height: item.height,
    transform: [a, 0 - b, c, 0 - d, x, y], // `0 - v` avoids -0
    hasEOL: item.hasEOL,
    fontName: item.fontName,
  };
}

/**
 * Converts bridge pages into parser input. Throws `PdfExtractionError` when the PDF
 * has no pages or no text layer at all (typically a scanned document).
 */
export function toRawPages(pages: PdfJsPage[]): RawPage[] {
  if (pages.length === 0) throw new PdfExtractionError('invalid', 'The PDF has no pages.');

  const rawPages = pages.map((page): RawPage => ({
    pageNumber: page.pageNumber,
    width: page.viewport.width,
    height: page.viewport.height,
    items: page.items.flatMap((item) => toRawItem(item, page.viewport) ?? []),
  }));

  const hasText = rawPages.some((page) => page.items.some((item) => item.str.trim() !== ''));
  if (!hasText) {
    throw new PdfExtractionError('no-text', 'The PDF has no text layer. It may be a scanned document.');
  }
  return rawPages;
}
