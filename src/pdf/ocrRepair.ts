import { findTextDefects, mergeOcr } from '../core/parser';
import type { RawPage } from '../core/parser/types';

/** Reads one page (1-based page number of the PDF) with OCR. */
export type RecognizePage = (pageNumber: number) => Promise<RawPage | undefined>;

/**
 * Re-reads the unreadable parts of a text-layer PDF with on-device OCR. OCR is an improvement only:
 * a page it cannot read keeps its original text.
 */
export async function repairWithOcr(
  pages: RawPage[],
  recognize: RecognizePage,
  onProgress?: (current: number, total: number) => void,
): Promise<RawPage[]> {
  const defects = findTextDefects(pages);
  // Local diagnostics (logcat): counts only, never document content.
  console.log(`[import] text layer on ${pages.length} page(s); ${defects.length} need OCR repair`);
  const repaired = new Map<number, RawPage>();
  for (const [index, defect] of defects.entries()) {
    onProgress?.(index + 1, defects.length);
    const page = pages.find((p) => p.pageNumber === defect.pageNumber);
    if (!page) continue;
    try {
      const ocr = await recognize(defect.pageNumber);
      if (ocr) repaired.set(page.pageNumber, mergeOcr(page, ocr, defect));
    } catch (error) {
      console.warn(`OCR repair of page ${defect.pageNumber} failed:`, error);
    }
  }
  return pages.map((page) => repaired.get(page.pageNumber) ?? page);
}
