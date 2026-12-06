import { finalizeOptions } from './options';
import { formatStem } from './premises';
import type { OptionLabel, ParsedOption, ParsedQuestion } from './types';

/*
 * OCR noise: a stray `|`, bullet or similar mark may precede a marker (`|A)`, `• 1.`). Only these
 * characters are tolerated, so real text is never eaten.
 */
/**
 * `12.`, `12)` or `12 )` followed by whitespace or end of line; OCR often reads the dot as a comma (`12,`).
 * "1.5 liters" and "1923." never match. The caller still requires the next expected number and a following `A)`.
 */
const QUESTION_RE = /^[|•·*~_]?\s*(\d{1,3})\s*[.),](?:\s+(.*))?$/;
/** `A)` or `A )` to `E)`; the option text may be empty (it then continues on the next lines). */
const OPTION_RE = /^[|•·*~_]?\s*([A-E])\s*\)\s*(.*)$/;
/** Start of an inline solution block. */
const SOLUTION_RE = /^çözüm\s*:\s*(.*)$/i;
/** Inline answer line, e.g. "Doğru cevap C şıkkıdır." */
const ANSWER_RE = /^do[ğg]ru\s+cevap\s*:?\s*([A-E])\s*[şs][ıiİI]kk[ıiİI]d[ıiİI]r\.?$/i;

const LEADING_TAGS_RE = /^(?:<[^>]*>\s*)+/;
const TRAILING_TAGS_RE = /(?:\s*<[^>]*>)+$/;
const HTML_TAG_RE = /<\/?(?:p|span|strong|b|i|em|u|div|sub|sup|ul|ol|li|font|h[1-6])\b[^>]*>/gi;

const LABELS: readonly OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];

type State = 'seekQuestion' | 'inStem' | 'inOption' | 'inExplanation' | 'closed';

interface Draft {
  number: number;
  stem: string;
  options: ParsedOption[];
  explanation: string;
  answer: OptionLabel | null;
}

export interface QuestionParseResult {
  questions: ParsedQuestion[];
  /** Lines before question 1 (e.g. the exam title). */
  preamble: string[];
}

const append = (base: string, line: string): string => (base ? `${base} ${line}` : line);
const stripTags = (line: string): string => line.replace(LEADING_TAGS_RE, '').replace(TRAILING_TAGS_RE, '');

/** Removes stray HTML from solution text: `<br>` becomes a line break, known tags vanish. */
function cleanSolution(text: string): string | null {
  const cleaned = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(HTML_TAG_RE, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
  return cleaned === '' ? null : cleaned;
}

/**
 * Decides whether a line that looks like question `number` really starts it.
 * Looks ahead: the next thing a real question shows is option `A)`. A fake marker
 * inside an option's or solution's wrapped text is followed by `D)`, `E)`, or by the real marker.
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
    const plain = stripTags(line);

    // 1. Question start: must be the next number AND look like a real start.
    // While a stem has no options yet, any numbered line is stem text.
    const expected = drafts.length + 1;
    const q = QUESTION_RE.exec(line);
    if (q && Number(q[1]) === expected && state !== 'inStem' && startsRealQuestion(lines, i, expected)) {
      current = { number: expected, stem: q[2] ?? '', options: [], explanation: '', answer: null };
      drafts.push(current);
      state = 'inStem';
      continue;
    }

    // 2. Inline answer and solution blocks belong to the current question.
    if (current) {
      const answer = ANSWER_RE.exec(plain);
      if (answer) {
        current.answer = (answer[1] ?? '').toUpperCase() as OptionLabel;
        state = 'closed';
        continue;
      }
      const solution = SOLUTION_RE.exec(plain);
      if (solution) {
        current.explanation = solution[1] ?? '';
        state = 'inExplanation';
        continue;
      }
    }

    // 3. Option start: must be the next label in A..E order, never inside a solution.
    const o = OPTION_RE.exec(line);
    const nextLabel = current ? LABELS[current.options.length] : undefined;
    const optionsOpen = state === 'inStem' || state === 'inOption';
    if (current && optionsOpen && o && nextLabel && o[1] === nextLabel) {
      current.options.push({ label: nextLabel, text: o[2] ?? '' });
      state = 'inOption';
      continue;
    }

    // 4. Anything else continues the current block.
    if (!current) {
      preamble.push(line);
    } else if (state === 'inOption') {
      const last = current.options[current.options.length - 1];
      if (last) last.text = append(last.text, line);
    } else if (state === 'inExplanation') {
      current.explanation = append(current.explanation, line);
    } else if (state === 'inStem') {
      current.stem = append(current.stem, line);
    }
    // 'closed': stray lines after the answer line are dropped until the next question.
  }

  const finished = drafts.map((d) => ({ draft: d, options: finalizeOptions(d.options.map((opt) => ({ label: opt.label, text: opt.text.trim() }))) }));
  const expectedOptions = Math.max(2, ...finished.map((f) => f.options.length));
  const questions = finished.map(({ draft: d, options }): ParsedQuestion => {
    const warnings: string[] = [];
    if (options.length < expectedOptions) {
      warnings.push(`Question ${d.number} has ${options.length} of ${expectedOptions} options.`);
    }
    return {
      number: d.number,
      text: formatStem(d.stem),
      options,
      correctOption: d.answer,
      explanation: cleanSolution(d.explanation),
      isUpdated: false,
      isCancelled: false,
      warnings,
    };
  });

  return { questions, preamble };
}
