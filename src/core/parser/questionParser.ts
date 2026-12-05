import type { OptionLabel, ParsedOption, ParsedQuestion } from './types';

/** `12.` or `12)` followed by whitespace or end of line. "1.5 liters" and "1923." never match. */
const QUESTION_RE = /^(\d{1,3})[.)](?:\s+(.*))?$/;
/** `A)` to `E)` at line start. Roman numerals (`I.`, `IV.`) never match. */
const OPTION_RE = /^([A-E])\)\s*(.*)$/;
const LABELS: readonly OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];

type State = 'seekQuestion' | 'inStem' | 'inOption';

interface Draft {
  number: number;
  stem: string;
  options: ParsedOption[];
}

export interface QuestionParseResult {
  questions: ParsedQuestion[];
  /** Lines before question 1 (e.g. the exam title). */
  preamble: string[];
}

const append = (base: string, line: string): string => (base ? `${base} ${line}` : line);

/**
 * Decides whether a line that looks like question `number` really starts it.
 * Looks ahead: the next thing a real question shows is option `A)`. A fake marker
 * inside an option's wrapped text is followed by `D)`, `E)`, or by the real marker.
 */
function startsRealQuestion(lines: string[], index: number, number: number): boolean {
  for (let j = index + 1; j < lines.length; j++) {
    const line = lines[j] ?? '';
    const option = OPTION_RE.exec(line);
    if (option) return option[1] === 'A';
    const question = QUESTION_RE.exec(line);
    if (question && Number(question[1]) === number) return false;
  }
  return false;
}

export function parseQuestions(lines: string[]): QuestionParseResult {
  const preamble: string[] = [];
  const drafts: Draft[] = [];
  let state: State = 'seekQuestion';
  let current: Draft | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';

    // 1. Question start: must be the next number AND look like a real start.
    // While a stem has no options yet, any numbered line is stem text.
    const expected = drafts.length + 1;
    const q = QUESTION_RE.exec(line);
    if (q && Number(q[1]) === expected && state !== 'inStem' && startsRealQuestion(lines, i, expected)) {
      current = { number: expected, stem: q[2] ?? '', options: [] };
      drafts.push(current);
      state = 'inStem';
      continue;
    }

    // 2. Option start: must be the next label in A..E order.
    const o = OPTION_RE.exec(line);
    const nextLabel = current ? LABELS[current.options.length] : undefined;
    if (current && o && o[1] === nextLabel && nextLabel) {
      current.options.push({ label: nextLabel, text: o[2] ?? '' });
      state = 'inOption';
      continue;
    }

    // 3. Anything else continues the current block.
    if (!current) {
      preamble.push(line);
    } else if (state === 'inOption') {
      const last = current.options[current.options.length - 1];
      if (last) last.text = append(last.text, line);
    } else {
      current.stem = append(current.stem, line);
    }
  }

  const expectedOptions = Math.max(2, ...drafts.map((d) => d.options.length));
  const questions = drafts.map((d): ParsedQuestion => {
    const warnings: string[] = [];
    if (d.options.length < expectedOptions) {
      warnings.push(`Question ${d.number} has ${d.options.length} of ${expectedOptions} options.`);
    }
    return {
      number: d.number,
      text: d.stem.trim(),
      options: d.options.map((opt) => ({ label: opt.label, text: opt.text.trim() })),
      correctOption: null,
      isUpdated: false,
      isCancelled: false,
      warnings,
    };
  });

  return { questions, preamble };
}
