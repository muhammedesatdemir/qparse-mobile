import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import type { RawPage } from '../../src/core/parser';
import { PAGE_HEIGHT, PAGE_WIDTH, sampleQuestion, singleColumnPage, textItem, twoColumnPage } from './builders';

/** Synthetic OCR artifacts only; all text is made-up placeholder content. */

function questionPages(): RawPage[] {
  return [
    twoColumnPage(1, [...sampleQuestion(1), ...sampleQuestion(2), ...sampleQuestion(3)], [...sampleQuestion(4), ...sampleQuestion(5)]),
  ];
}

/** Key page: numbers 1..5 in one row; `letters` is ONE item spanning all five cells, as OCR may report it. */
function keyPageWithBlock(letters: string): RawPage {
  const numbers = [1, 2, 3, 4, 5].map((n) => textItem(String(n), 60 + (n - 1) * 40, 660));
  const block = { ...textItem(letters, 60, 644), width: 165 };
  return { pageNumber: 2, width: PAGE_WIDTH, height: PAGE_HEIGHT, items: [textItem('CEVAP ANAHTARI', 40, 700), ...numbers, block] };
}

const answersOf = (pages: RawPage[]) => parseExam(pages).questions.map((q) => q.correctOption);

describe('answer key table with OCR-merged cells', () => {
  it.each(['BCDEA', 'B C D E A', 'B|C|D|E|A', 'B | C | D | E | A'])('splits the letters block %j', (letters) => {
    expect(answersOf([...questionPages(), keyPageWithBlock(letters)])).toEqual(['B', 'C', 'D', 'E', 'A']);
  });

  it('splits a numbers block too', () => {
    const letters = [..."BCDEA"].map((letter, i) => textItem(letter, 62 + i * 40, 644));
    const page: RawPage = {
      pageNumber: 2,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      items: [textItem('CEVAP ANAHTARI', 40, 700), { ...textItem('1 2 3 4 5', 60, 660), width: 165 }, ...letters],
    };
    expect(answersOf([...questionPages(), page])).toEqual(['B', 'C', 'D', 'E', 'A']);
  });

  it('leaves a normal one-letter-per-cell table untouched', () => {
    const letters = [..."BCDEA"].map((letter, i) => textItem(letter, 62 + i * 40, 644));
    const numbers = [1, 2, 3, 4, 5].map((n) => textItem(String(n), 60 + (n - 1) * 40, 660));
    const page: RawPage = { pageNumber: 2, width: PAGE_WIDTH, height: PAGE_HEIGHT, items: [textItem('CEVAP ANAHTARI', 40, 700), ...numbers, ...letters] };
    expect(answersOf([...questionPages(), page])).toEqual(['B', 'C', 'D', 'E', 'A']);
  });
});

describe('question markers with OCR noise', () => {
  const noisy = [
    '1, Sample stem for question 1?',
    '|A) Alpha 1',
    'B) Bravo 1',
    '• C) Charlie 1',
    'D) Delta 1',
    'E) Echo 1',
    ...sampleQuestion(2),
    '3, Third stem?',
    'A ) One',
    'B ) Two',
  ];

  it('accepts a comma after the question number and stray marks before markers', () => {
    const { questions } = parseExam([singleColumnPage(1, noisy)]);
    expect(questions.map((q) => q.number)).toEqual([1, 2, 3]);
    expect(questions[0]?.text).toBe('Sample stem for question 1?');
    expect(questions[0]?.options.map((o) => `${o.label}:${o.text}`)).toEqual(['A:Alpha 1', 'B:Bravo 1', 'C:Charlie 1', 'D:Delta 1', 'E:Echo 1']);
  });

  it('does not start a question from a comma line inside an option', () => {
    const lines = [...sampleQuestion(1).slice(0, 3), '2, 3 and 4 are all true', 'C) Charlie 1', 'D) Delta 1', 'E) Echo 1', ...sampleQuestion(2)];
    const { questions } = parseExam([singleColumnPage(1, lines)]);
    expect(questions.map((q) => q.number)).toEqual([1, 2]);
    expect(questions[0]?.options[1]?.text).toBe('Bravo 1 2, 3 and 4 are all true');
  });

  it('never treats decimals or prose with a comma as markers', () => {
    const lines = ['1. Mix 1,5 liters of water with 2,5 liters of juice?', 'A) Alpha', 'B) Bravo', 'C) Charlie', 'D) Delta', 'E) Echo'];
    const { questions } = parseExam([singleColumnPage(1, lines)]);
    expect(questions).toHaveLength(1);
    expect(questions[0]?.text).toBe('Mix 1,5 liters of water with 2,5 liters of juice?');
  });
});
