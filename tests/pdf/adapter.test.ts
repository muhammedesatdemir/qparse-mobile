import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { isUpright } from '../../src/core/parser/filters';
import type { RawPage } from '../../src/core/parser/types';
import { PdfExtractionError, toRawPages } from '../../src/pdf/adapter';
import type { PdfJsPage, PdfJsTextItem } from '../../src/pdf/adapter';
import { standardExamPages } from '../parser/builders';

const item = (str: string, transform: number[], width = 50): PdfJsTextItem => ({ str, transform, width, height: 10 });

/** pdf.js viewport for an unrotated page whose visible box starts at (x0, y0). */
const viewport = (width: number, height: number, x0 = 0, y0 = 0) => ({
  width,
  height,
  transform: [1, 0, 0, -1, -x0, y0 + height],
});

describe('toRawPages coordinates', () => {
  it('keeps pdf.js user-space coordinates: origin bottom-left, y up', () => {
    const [page] = toRawPages([
      { pageNumber: 1, viewport: viewport(600, 800), items: [item('top', [10, 0, 0, 10, 72, 740]), item('low', [10, 0, 0, 10, 72, 60])] },
    ]);
    const [top, low] = page!.items;
    expect(top).toMatchObject({ str: 'top', x: 72, y: 740, transform: [10, 0, 0, 10, 72, 740] });
    expect(top!.y).toBeGreaterThan(low!.y); // higher on the page means larger y
    expect(page).toMatchObject({ pageNumber: 1, width: 600, height: 800 });
  });

  it('removes a non-zero page box origin', () => {
    const [page] = toRawPages([
      { pageNumber: 1, viewport: viewport(600, 800, 10, 20), items: [item('a', [10, 0, 0, 10, 110, 220])] },
    ]);
    expect(page!.items[0]).toMatchObject({ x: 100, y: 200 });
  });

  it('turns text on a /Rotate 90 page upright', () => {
    const [page] = toRawPages([
      {
        pageNumber: 1,
        viewport: { width: 800, height: 600, transform: [0, 1, 1, 0, 0, 0] },
        items: [item('side', [0, 10, -10, 0, 50, 100])],
      },
    ]);
    expect(page!.items[0]).toMatchObject({ x: 100, y: 550, transform: [10, 0, 0, 10, 100, 550] });
    expect(isUpright(page!.items[0]!)).toBe(true);
  });

  it('keeps diagonal text diagonal so the parser can drop watermarks', () => {
    const [page] = toRawPages([
      {
        pageNumber: 1,
        viewport: viewport(600, 800),
        items: [item('body', [10, 0, 0, 10, 40, 400]), item('SAMPLE', [8.5, 8.5, -8.5, 8.5, 150, 300])],
      },
    ]);
    expect(isUpright(page!.items[0]!)).toBe(true);
    expect(isUpright(page!.items[1]!)).toBe(false);
  });

  it('skips malformed items', () => {
    const [page] = toRawPages([
      {
        pageNumber: 1,
        viewport: viewport(600, 800),
        items: [item('ok', [10, 0, 0, 10, 40, 400]), item('short', [1, 2, 3]), item('nan', [10, 0, 0, 10, NaN, 400]), item('w', [10, 0, 0, 10, 1, 1], NaN)],
      },
    ]);
    expect(page!.items.map((i) => i.str)).toEqual(['ok']);
  });
});

describe('toRawPages errors', () => {
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return error instanceof PdfExtractionError ? error.code : 'other';
    }
    return 'none';
  };

  it('rejects a document without pages', () => {
    expect(code(() => toRawPages([]))).toBe('invalid');
  });

  it('reports a missing text layer (scanned PDF)', () => {
    const empty: PdfJsPage = { pageNumber: 1, viewport: viewport(600, 800), items: [item('  ', [10, 0, 0, 10, 1, 1])] };
    expect(code(() => toRawPages([empty, { ...empty, pageNumber: 2, items: [] }]))).toBe('no-text');
  });
});

describe('contract with the parser', () => {
  it('parses pdf.js-shaped pages to the same exam as native RawPages', () => {
    // Builder pages already use PDF user space, so mapping them to pdf.js shape must be lossless.
    const original: RawPage[] = standardExamPages();
    const asPdfJs: PdfJsPage[] = original.map((page) => ({
      pageNumber: page.pageNumber,
      viewport: viewport(page.width, page.height),
      items: page.items.map(({ str, transform, width, height }) => ({ str, transform, width, height })),
    }));

    const exam = parseExam(toRawPages(asPdfJs));
    expect(exam).toEqual(parseExam(original));
    expect(exam.questions).toHaveLength(9);
    expect(exam.questions[8]?.correctOption).toBe('C');
  });
});
