import type { RawPage, RawTextItem } from '../core/parser/types';
import type { OcrLine, OcrPageResult } from '../../modules/qslice-ocr';

/**
 * Scanned pages are never perfectly straight. Lines tilted by less than this many degrees are
 * treated as upright so the parser's watermark filter (which drops tilted text) keeps them.
 */
export const UPRIGHT_SNAP_DEGREES = 3;

/** OCR boxes include descenders; the text baseline sits about this fraction of the box height above the bottom. */
const BASELINE_FRACTION = 0.2;

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Normalizes `-0` to `0` so matrices compare cleanly. */
const clean = (value: number): number => (value === 0 ? 0 : value);

function lineToItem(line: OcrLine, scaleX: number, scaleY: number, pageHeight: number): RawTextItem | null {
  const { text, left, top, right, bottom, angle } = line;
  if (typeof text !== 'string' || text.trim() === '') return null;
  if (![left, top, right, bottom].every(isFiniteNumber) || right <= left || bottom <= top) return null;

  const width = (right - left) * scaleX;
  const height = (bottom - top) * scaleY;
  // Pixels are top-left based with y growing down; the parser wants PDF space (bottom-left, y up).
  const x = left * scaleX;
  const y = pageHeight - bottom * scaleY + height * BASELINE_FRACTION;

  const degrees = isFiniteNumber(angle) && Math.abs(angle) >= UPRIGHT_SNAP_DEGREES ? angle : 0;
  // ML Kit reports clockwise-positive angles; PDF space is y-up, so the same text turns counter-clockwise by -angle.
  const radians = (-degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    str: text.trim(),
    x,
    y,
    width,
    height,
    transform: [clean(height * cos), clean(height * sin), clean(-height * sin), clean(height * cos), x, y],
  };
}

/** Converts ML Kit page results (pixel boxes, top-left origin) into parser input in PDF points. */
export function ocrPagesToRawPages(results: OcrPageResult[]): RawPage[] {
  return results.map((result): RawPage => {
    const { pageWidth, pageHeight, bitmapWidth, bitmapHeight } = result;
    const valid = [pageWidth, pageHeight, bitmapWidth, bitmapHeight].every((n) => isFiniteNumber(n) && n > 0);
    const scaleX = valid ? pageWidth / bitmapWidth : 1;
    const scaleY = valid ? pageHeight / bitmapHeight : 1;
    const items = valid
      ? result.lines.flatMap((line) => lineToItem(line, scaleX, scaleY, pageHeight) ?? [])
      : [];
    return { pageNumber: result.pageNumber, width: valid ? pageWidth : 0, height: valid ? pageHeight : 0, items, scanned: true };
  });
}
