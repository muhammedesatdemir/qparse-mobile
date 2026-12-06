import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfExtractionError } from '../../src/pdf/adapter';
import { MAX_PDF_BYTES, assertPdfSize } from '../../src/pdf/limits';
import { readFileAsBase64 } from '../../src/pdf/readFile';

afterEach(() => vi.unstubAllGlobals());

describe('PDF size limit', () => {
  it('is 25 MB', () => {
    expect(MAX_PDF_BYTES).toBe(25 * 1024 * 1024);
  });

  it('accepts files up to the limit and rejects larger ones', () => {
    expect(() => assertPdfSize(MAX_PDF_BYTES)).not.toThrow();
    expect(() => assertPdfSize(MAX_PDF_BYTES + 1)).toThrow(PdfExtractionError);
    try {
      assertPdfSize(MAX_PDF_BYTES + 1);
    } catch (error) {
      expect((error as PdfExtractionError).code).toBe('file-too-large');
    }
  });

  it('readFileAsBase64 rejects an oversized blob before encoding it', async () => {
    const blob = { size: MAX_PDF_BYTES + 1 };
    vi.stubGlobal('fetch', async () => ({ blob: async () => blob }));
    // FileReader is not defined in Node: reaching it would throw a ReferenceError instead.
    await expect(readFileAsBase64('file:///big.pdf')).rejects.toMatchObject({ code: 'file-too-large' });
  });
});
