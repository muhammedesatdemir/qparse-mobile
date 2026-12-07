/*
 * A watermark or OCR can swallow a question number. The question then lands inside the previous question's
 * last option, recognisable by a `?` line followed by an option list that starts over.
 */

export interface LostQuestion {
  /** Lines that really belong to the previous option. */
  keep: string[];
  /** Lines of the new question's stem. */
  stem: string[];
  /** Text of the new question's `A` when its marker was lost too; `null` when the `A)` line is still to come. */
  optionA: string | null;
}

const QUESTION_END_RE = /\?\s*["'”’)]?$/;
/** Wrapped option text usually continues in lower case; a stem starts with a capital, digit, quote or dash. */
const STEM_START_RE = /^[\p{Lu}\d"“'\-–•]/u;
const MAX_OPTION_A_LINES = 3;

/** `tail` is the latest option's lines; `marker` is the letter of the option line that does not fit. */
export function findLostQuestion(tail: string[], marker: string, optionCount: number): LostQuestion | null {
  if (optionCount < 2 || (marker !== 'A' && marker !== 'B')) return null;
  // The first line is the option itself (or two lines when its marker stood alone).
  const first = tail[0]?.trim() ? 1 : 2;
  let end = -1;
  for (let i = tail.length - 1; i >= first; i--) {
    if (QUESTION_END_RE.test(tail[i] ?? '')) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const after = tail.slice(end + 1);
  // Before `A)` nothing may follow the question; before `B)` what follows is the text of `A`.
  if (marker === 'A' ? after.length > 0 : after.length > MAX_OPTION_A_LINES) return null;

  const found = tail.findIndex((line, i) => i >= first && i <= end && STEM_START_RE.test(line));
  const start = found < 0 ? first : found;
  return {
    keep: tail.slice(0, start),
    stem: tail.slice(start, end + 1),
    optionA: marker === 'A' ? null : after.join(' ').replace(/^A\s*[.:]?\s+/, '').trim(),
  };
}
