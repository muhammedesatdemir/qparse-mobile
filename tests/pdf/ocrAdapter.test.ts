import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import type { RawPage } from '../../src/core/parser';
import { UPRIGHT_SNAP_DEGREES, ocrPagesToRawPages } from '../../src/pdf/ocrAdapter';
import type { OcrLine, OcrPageResult } from '../../modules/qslice-ocr';
import { standardExamPages } from '../parser/builders';

const SCALE = 2; // bitmap pixels per PDF point in these tests

function page(lines: OcrLine[], overrides: Partial<OcrPageResult> = {}): OcrPageResult {
  return { pageNumber: 1, pageWidth: 600, pageHeight: 800, bitmapWidth: 1200, bitmapHeight: 1600, lines, ...overrides };
}

const line = (text: string, left: number, top: number, right: number, bottom: number, angle = 0): OcrLine => ({
  text, left, top, right, bottom, angle,
});

describe('ocrPagesToRawPages: coordinates', () => {
  it('scales pixels to PDF points and flips y to a bottom-left origin', () => {
    const [raw] = ocrPagesToRawPages([page([line('Hello', 200, 100, 400, 140)])]);
    const item = raw?.items[0];
    expect(raw).toMatchObject({ pageNumber: 1, width: 600, height: 800 });
    expect(item).toMatchObject({ str: 'Hello', x: 100, width: 100, height: 20 });
    // Box bottom is 70pt from the top = 730pt up; the baseline sits 20% of the height above it.
    expect(item?.y).toBeCloseTo(730 + 20 * 0.2, 6);
  });

  it('flags pages as scanned so the parser uses the taller footer band', () => {
    expect(ocrPagesToRawPages([page([line('x', 0, 0, 10, 10)])])[0]?.scanned).toBe(true);
  });

  it('keeps higher lines above lower ones (larger y = higher on the page)', () => {
    const [raw] = ocrPagesToRawPages([page([line('top', 10, 100, 110, 120), line('bottom', 10, 900, 110, 920)])]);
    expect(raw?.items[0]?.y).toBeGreaterThan(raw?.items[1]?.y ?? Infinity);
  });

  it('handles non-uniform scales (bitmap capped on one axis)', () => {
    const [raw] = ocrPagesToRawPages([page([line('x', 100, 0, 200, 80)], { bitmapWidth: 600, bitmapHeight: 1600 })]);
    expect(raw?.items[0]).toMatchObject({ x: 100, width: 100, height: 40 });
  });
});

describe('ocrPagesToRawPages: tilt', () => {
  it('builds an upright matrix for straight and slightly skewed scans', () => {
    const slight = UPRIGHT_SNAP_DEGREES - 0.5;
    const [raw] = ocrPagesToRawPages([page([line('a', 0, 0, 100, 20), line('b', 0, 40, 100, 60, slight)])]);
    for (const item of raw?.items ?? []) {
      expect(item.transform.slice(0, 4)).toEqual([10, 0, 0, 10]); // 20px tall = 10pt at half scale
    }
  });

  it('maps a clockwise 45 degree line to a clockwise-turned PDF matrix', () => {
    const [raw] = ocrPagesToRawPages([page([line('MARK', 0, 0, 200, 40, 45)])]);
    const [a = 0, b = 0, c = 0, d = 0] = raw?.items[0]?.transform ?? [];
    expect(a).toBeCloseTo(20 * Math.SQRT1_2, 6); // 40px = 20pt tall, scaled by cos(45deg)
    expect(b).toBeLessThan(0); // clockwise in a y-up space is a negative rotation
    expect(c).toBeCloseTo(-b, 6);
    expect(d).toBeCloseTo(a, 6);
  });
});

describe('ocrPagesToRawPages: invalid input', () => {
  it('skips blank, inverted, non-finite and degenerate lines', () => {
    const [raw] = ocrPagesToRawPages([
      page([
        line('   ', 0, 0, 100, 20),
        line('flipped', 100, 0, 50, 20),
        line('flat', 0, 20, 100, 20),
        line('nan', Number.NaN, 0, 100, 20),
        line('ok', 0, 0, 100, 20),
      ]),
    ]);
    expect(raw?.items.map((item) => item.str)).toEqual(['ok']);
  });

  it('returns an empty page when the sizes are unusable', () => {
    const [raw] = ocrPagesToRawPages([page([line('x', 0, 0, 10, 10)], { bitmapWidth: 0 })]);
    expect(raw?.items).toEqual([]);
  });

  it('handles a page without lines', () => {
    expect(ocrPagesToRawPages([page([])])[0]?.items).toEqual([]);
  });
});

/** Inverse of the adapter: turns synthetic PDF-space pages into what the OCR engine would report. */
function toOcr(pages: RawPage[]): OcrPageResult[] {
  return pages.map((p) => ({
    pageNumber: p.pageNumber,
    pageWidth: p.width,
    pageHeight: p.height,
    bitmapWidth: p.width * SCALE,
    bitmapHeight: p.height * SCALE,
    lines: p.items.map((item) => {
      const [a = 1, b = 0] = item.transform;
      const bottom = (p.height - item.y + item.height * 0.2) * SCALE;
      return {
        text: item.str,
        left: item.x * SCALE,
        top: bottom - item.height * SCALE,
        right: (item.x + item.width) * SCALE,
        bottom,
        angle: (-Math.atan2(b, a) * 180) / Math.PI,
      };
    }),
  }));
}

describe('OCR output through the parser', () => {
  it('parses like the original page, including the dropped diagonal watermark', () => {
    const original = standardExamPages();
    const viaOcr = ocrPagesToRawPages(toOcr(original));
    expect(viaOcr.some((p) => p.items.some((item) => item.str === 'SAMPLE COPY'))).toBe(true); // still present as input
    const expected = parseExam(original);
    const actual = parseExam(viaOcr);
    expect(actual.questions).toHaveLength(9);
    expect(actual.questions).toEqual(expected.questions);
    expect(actual.questions[3]?.isCancelled).toBe(true);
    expect(actual.questions[8]?.correctOption).toBe('C');
  });
});
