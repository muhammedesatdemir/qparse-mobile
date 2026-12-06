import { PdfExtractionError } from './adapter';

/** Largest PDF accepted for import. Bigger files risk exhausting memory in the WebView. */
export const MAX_PDF_BYTES = 25 * 1024 * 1024;

export const MAX_PDF_MB = MAX_PDF_BYTES / (1024 * 1024);

/** Throws `PdfExtractionError('file-too-large')` when `bytes` exceeds the limit. */
export function assertPdfSize(bytes: number): void {
  if (bytes > MAX_PDF_BYTES) {
    throw new PdfExtractionError('file-too-large', `The PDF is ${bytes} bytes; the limit is ${MAX_PDF_BYTES}.`);
  }
}
