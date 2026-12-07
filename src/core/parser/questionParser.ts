import { PARSER_CONFIG } from './config';
import { CANCELLED_STEM_RE, OPTION_RE, QUESTION_RE, startsRealQuestion } from './markers';
import { finalizeOptions } from './options';
import { findLostQuestion } from './lostQuestion';
import { formatStem } from './premises';
import type { OptionLabel, ParsedOption, ParsedQuestion } from './types';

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
  /** Lines of the latest option: its first line, then everything appended to it. */
  tail: string[];
}

export interface QuestionParseResult {
  questions: ParsedQuestion[];
  /** Lines before question 1 (e.g. the exam title). */
  preamble: string[];
  /** Skipped or unreadable question numbers. */
  warnings: string[];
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
 * The next question number is normally required. If it never shows up (unreadable question), a slightly higher
 * number that clearly starts a question resynchronizes the parser instead of losing everything after it.
 */
function acceptsNumber(lines: string[], index: number, number: number, expected: number): boolean {
  if (number === expected) return startsRealQuestion(lines, index, number);
  if (expected === 1 || number < expected || number > expected + PARSER_CONFIG.maxNumberGap) return false;
  if (!startsRealQuestion(lines, index, number, true)) return false;
  return !lines.some(
    (line, j) => j > index && Number(QUESTION_RE.exec(line)?.[1]) === expected && startsRealQuestion(lines, j, expected),
  );
}

export function parseQuestions(lines: string[]): QuestionParseResult {
  const preamble: string[] = [];
  const drafts: Draft[] = [];
  let state: State = 'seekQuestion';
  let current: Draft | undefined;
  const skipped: string[] = [];
  let expected = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const plain = stripTags(line);

    // 1. Question start: must be the next number AND look like a real start.
    // While a stem has no options yet, any numbered line is stem text.
    const q = QUESTION_RE.exec(line);
    const number = Number(q?.[1] ?? 0);
    if (q && state !== 'inStem') {
      if (number === expected && CANCELLED_STEM_RE.test(q[2] ?? '')) {
        skipped.push(`Question ${number} is cancelled and has no options.`);
        expected++;
        current = undefined;
        state = 'closed';
        continue;
      }
      if (acceptsNumber(lines, i, number, expected)) {
        for (let n = expected; n < number; n++) skipped.push(`Question ${n} could not be read.`);
        current = { number, stem: q[2] ?? '', options: [], explanation: '', answer: null, tail: [] };
        drafts.push(current);
        expected = number + 1;
        state = 'inStem';
        continue;
      }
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
    let nextLabel = current ? LABELS[current.options.length] : undefined;
    // Options starting over inside the last option mean the next question's number was not read.
    if (current && state === 'inOption' && o && o[1] !== nextLabel) {
      const lost = findLostQuestion(current.tail, o[1] ?? '', current.options.length);
      const last = current.options[current.options.length - 1];
      if (lost && last) {
        last.text = lost.keep.join(' ').trim();
        const numbered = QUESTION_RE.exec(lost.stem[0] ?? '');
        const read = Number(numbered?.[1] ?? 0);
        const valid = read >= expected && read <= expected + PARSER_CONFIG.maxNumberGap;
        const recovered = valid ? read : expected;
        const stem = valid ? [numbered?.[2] ?? '', ...lost.stem.slice(1)] : lost.stem;
        skipped.push(`Question ${recovered} was recovered from the previous question's options.`);
        const options: ParsedOption[] = lost.optionA === null ? [] : [{ label: 'A', text: lost.optionA }];
        current = { number: recovered, stem: stem.join(' ').trim(), options, explanation: '', answer: null, tail: [] };
        drafts.push(current);
        expected = recovered + 1;
        nextLabel = LABELS[options.length];
      }
    }
    const optionsOpen = state === 'inStem' || state === 'inOption';
    if (current && optionsOpen && o && nextLabel && o[1] === nextLabel) {
      current.options.push({ label: nextLabel, text: o[2] ?? '' });
      current.tail = [o[2] ?? ''];
      state = 'inOption';
      continue;
    }

    // 4. Anything else continues the current block.
    if (!current) {
      if (state === 'seekQuestion') preamble.push(line);
    } else if (state === 'inOption') {
      const last = current.options[current.options.length - 1];
      if (last) last.text = append(last.text, line);
      current.tail.push(line);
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

  return { questions, preamble, warnings: skipped };
}
