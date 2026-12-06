import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import type { RawPage } from '../../src/core/parser';
import { bookletLetter } from '../../src/core/parser/keyGroups';
import { cleanOptionNoise } from '../../src/core/parser/options';
import { keyPage, sampleQuestion, standardExamPages, textItem, twoColumnPage } from '../parser/builders';

const opt = (label: 'A' | 'B' | 'C' | 'D' | 'E', text: string) => ({ label, text });
const base = [opt('A', 'alpha'), opt('B', 'beta'), opt('C', 'gamma'), opt('D', 'delta')];

/** Key page whose heading line also names its booklet, like `CEVAP ANAHTARI   B Grubu`. */
function labelledKey(pageNumber: number, answers: string, letter: string): RawPage {
  const page = keyPage(pageNumber, answers);
  return { ...page, items: [...page.items, textItem(`${letter} Grubu`, 300, 700)] };
}

function examPages(title: string): RawPage[] {
  const [first, second] = standardExamPages();
  if (!first || !second) throw new Error('fixture missing');
  const left = ['Sample Practice Exam ' + title, ...sampleQuestion(1), ...sampleQuestion(2), ...sampleQuestion(3)];
  return [
    twoColumnPage(1, left, [...sampleQuestion(4), ...sampleQuestion(5), ...sampleQuestion(6)]),
    second,
  ];
}

const answersOf = (pages: RawPage[]): string =>
  parseExam(pages)
    .questions.map((q) => q.correctOption ?? '-')
    .join('');

describe('multi-booklet answer keys', () => {
  it('uses the key of the booklet named in the title stamp', () => {
    const pages = [...examPages('- B'), labelledKey(3, 'ABCDEABCD', 'A'), labelledKey(4, 'BCDEABCDE', 'B')];
    expect(answersOf(pages)).toBe('BCDEABCDE');
  });

  it('uses group A when the title says A', () => {
    const pages = [...examPages('A Grubu'), labelledKey(3, 'ABCDEABCD', 'A'), labelledKey(4, 'BCDEABCDE', 'B')];
    expect(answersOf(pages)).toBe('ABCDEABCD');
  });

  it('keeps the first key when the booklet cannot be detected', () => {
    const pages = [...examPages(''), labelledKey(3, 'ABCDEABCD', 'A'), labelledKey(4, 'BCDEABCDE', 'B')];
    expect(answersOf(pages)).toBe('ABCDEABCD');
  });

  it('never lets a later key fill gaps of the first one', () => {
    const pages = [...examPages(''), keyPage(3, 'AB-DEABCD'), keyPage(4, 'BCDEABCDE')];
    const exam = parseExam(pages);
    expect(exam.questions.map((q) => q.correctOption ?? '-').join('')).toBe('AB-DEABCD');
  });

  it('ignores question pages of later booklets after the first key', () => {
    const pages = [...examPages(''), keyPage(3, 'ABCDEABCD'), twoColumnPage(4, [...sampleQuestion(1)], [...sampleQuestion(2)])];
    expect(answersOf(pages)).toBe('ABCDEABCD');
  });

  it('reads booklet letters from stamps and headings', () => {
    expect(bookletLetter('A Grubu')).toBe('A');
    expect(bookletLetter('Kitapçık: C')).toBe('C');
    expect(bookletLetter('Booklet D')).toBe('D');
    expect(bookletLetter('2026 YAZ OKULU -B')).toBe('B');
    expect(bookletLetter('Plain heading')).toBeNull();
  });
});

describe('cleanOptionNoise: term and booklet stamps', () => {
  it('removes a single-year stamp with a booklet letter', () => {
    const out = cleanOptionNoise([...base, opt('E', 'III, V ve V 2026 YAZ OKULU -A')]);
    expect(out[4]?.text).toBe('III, V ve V');
  });

  it.each([
    ['final', 'xyz 2026 FİNAL -B', 'xyz'],
    ['mid-term', 'xyz 2025 GÜZ ARA', 'xyz'],
    ['spring', 'xyz 2026 BAHAR ARA -C', 'xyz'],
    ['term end', 'xyz 2026 DÖNEM SONU', 'xyz'],
  ])('removes the %s stamp', (_name, text, expected) => {
    expect(cleanOptionNoise([...base, opt('E', text)])[4]?.text).toBe(expected);
  });

  it('keeps genuine year and date options', () => {
    expect(cleanOptionNoise([...base, opt('E', 'Founded in 2026')])[4]?.text).toBe('Founded in 2026');
    expect(cleanOptionNoise([...base, opt('E', '2025-2026')])[4]?.text).toBe('2025-2026');
    const years = [opt('A', '2024 yaz'), opt('B', '2025 yaz'), opt('C', '2026 yaz'), opt('D', '2027 yaz'), opt('E', 'it was 2028 yaz')];
    expect(cleanOptionNoise(years)[4]?.text).toBe('it was 2028 yaz');
  });
});
