/* Question and option line markers, shared by the question parser and the booklet segmenter. */

/*
 * OCR noise: a stray `|`, bullet or similar mark may precede a marker (`|A)`, `• 1.`). Only these
 * characters are tolerated, so real text is never eaten.
 */
/**
 * `12.`, `12)` or `12 )` followed by whitespace or end of line; OCR often reads the dot as a comma (`12,`).
 * "1.5 liters" and "1923." never match. Callers still check the number and a following `A)`.
 */
export const QUESTION_RE = /^[|•·*~_]?\s*(\d{1,3})\s*[.),](?:\s+(.*))?$/;
/** `A)` or `A )` to `E)`; the option text may be empty (it then continues on the next lines). */
export const OPTION_RE = /^[|•·*~_]?\s*([A-E])\s*\)\s*(.*)$/;
/** A numbered line that announces a cancelled question; it has no options. */
export const CANCELLED_STEM_RE = /^bu\s+soru\s+[iİ]ptal\s+ed[iİ]lm[iİ]şt[iİ]r\.?$/i;

/**
 * Decides whether a line that looks like question `number` really starts it.
 * Looks ahead: the next thing a real question shows is option `A)`. A fake marker
 * inside an option's or solution's wrapped text is followed by `D)`, `E)`, or by the real marker.
 * `strict` also rejects any other numbered line before the `A)`.
 */
export function startsRealQuestion(lines: string[], index: number, number: number, strict = false): boolean {
  for (let j = index + 1; j < lines.length; j++) {
    const line = lines[j] ?? '';
    const option = OPTION_RE.exec(line);
    if (option) return option[1] === 'A';
    const question = QUESTION_RE.exec(line);
    if (question && (strict || Number(question[1]) === number)) return false;
  }
  return false;
}
