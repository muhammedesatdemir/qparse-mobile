/** One recognized text line. Pixel box in the rendered bitmap, origin top-left, y grows downward. */
export interface OcrLine {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Rotation of the line in degrees as reported by ML Kit (positive = clockwise on screen). */
  angle: number;
}

/** One scanned page: page size in PDF points, bitmap size in pixels, and its lines. */
export interface OcrPageResult {
  /** 1-based page number in the PDF. */
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  bitmapWidth: number;
  bitmapHeight: number;
  lines: OcrLine[];
  /** Diagnostics: which reader produced the text and how the key table passes scored. Absent on older builds. */
  engine?: string;
}

export interface OcrProgress {
  /** 1-based index of the page being scanned within the requested range. */
  current: number;
  total: number;
}

/** Error codes thrown by the native module. */
export type OcrErrorCode = 'ERR_PDF_PASSWORD' | 'ERR_PDF_INVALID' | 'ERR_OCR_RANGE' | 'ERR_OCR_CONTEXT';
