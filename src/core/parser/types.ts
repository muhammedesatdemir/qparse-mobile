/**
 * Parser data contract. Library-independent and serializable.
 *
 * Coordinate convention (same as pdf.js `getTextContent()` in PDF user space):
 * origin is the bottom-left of the page, so a LARGER `y` is HIGHER on the page.
 * `x` / `y` are `transform[4]` / `transform[5]` (the text baseline origin).
 */

// ---- Input ----

export type TextSource = 'pdf' | 'ocr';

export interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** PDF text matrix `[a, b, c, d, e, f]`; used to detect rotated or skewed text. */
  transform: number[];
  hasEOL?: boolean;
  fontName?: string;
  /** Set on items merged in from OCR; otherwise the page's `scanned` flag decides. */
  source?: TextSource;
}

export interface RawPage {
  pageNumber: number;
  width: number;
  height: number;
  items: RawTextItem[];
  /** Text came from OCR rather than a PDF text layer; the parser uses a taller footer band. */
  scanned?: boolean;
}

// ---- Output ----

export type OptionLabel = 'A' | 'B' | 'C' | 'D' | 'E';

export interface ParsedOption {
  label: OptionLabel;
  text: string;
}

export interface ParsedQuestion {
  number: number;
  text: string;
  options: ParsedOption[];
  /** `null` when unknown (no key entry or inline answer) or when the question was cancelled. */
  correctOption: OptionLabel | null;
  /** Inline solution text (`Çözüm :` block) with HTML removed, or `null`. */
  explanation: string | null;
  /** The answer key footnotes changed this question's answer. */
  isUpdated: boolean;
  /** The answer key footnotes cancelled this question. */
  isCancelled: boolean;
  warnings: string[];
}

export interface SourcePages {
  questions: number[];
  answerKey: number[];
}

export interface ParsedExam {
  /** First text line before question 1, or `null`. */
  title: string | null;
  questions: ParsedQuestion[];
  metadata: {
    pageCount: number;
    questionCount: number;
    hasAnswerKey: boolean;
    /** PDF page numbers behind the imported booklet and its answer key. Set by `parseExam`. */
    sourcePages?: SourcePages;
  };
  /** Exam-level warnings. Question-level ones live on each question. */
  warnings: string[];
}
