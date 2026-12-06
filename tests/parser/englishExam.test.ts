import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { block, keyPage, question, singleColumnPage, textItem, twoColumnPage } from './builders';

/** English-language exam content (made-up). The parser must handle it as well as Turkish. */

const english = (n: number) =>
  question(n, `Which statement about process ${n} is true?`, [
    'It always runs twice',
    'It never starts',
    'It runs once per request',
    'It cannot be repeated',
    'None of the above',
  ]);

describe('English questions, options and answer key', () => {
  it('parses English stems and options in two columns with a table key', () => {
    const pages = [twoColumnPage(1, [...english(1), ...english(2)], [...english(3), ...english(4)]), keyPage(2, 'CABD')];
    const exam = parseExam(pages);
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(exam.questions[0]?.text).toContain('Which statement');
    expect(exam.questions[2]?.options[4]?.text).toBe('None of the above');
    expect(exam.questions.map((q) => q.correctOption).join('')).toBe('CABD');
    expect(exam.warnings).toEqual([]);
  });

  it('reads a key page headed "ANSWER KEY"', () => {
    const key = keyPage(2, 'BCAD');
    const items = key.items.map((item) => (item.str === 'CEVAP ANAHTARI' ? { ...item, str: 'ANSWER KEY' } : item));
    const exam = parseExam([singleColumnPage(1, [...english(1), ...english(2), ...english(3), ...english(4)]), { ...key, items }]);
    expect(exam.questions.map((q) => q.correctOption).join('')).toBe('BCAD');
  });

  it('does not mistake English text for markers', () => {
    const lines = [
      '1. Version 2.0 of the sample was released in 1999. What changed?',
      'A) Step 1. Open the file',
      'B) Step 2. Save the file',
      'C) 3. Close the file',
      'D) Nothing',
      'E) All of them',
    ];
    const exam = parseExam([{ ...singleColumnPage(1, lines), items: block(lines, 40).concat([textItem('Page 1 of 1', 280, 30)]) }]);
    expect(exam.questions).toHaveLength(1);
    expect(exam.questions[0]?.options).toHaveLength(5);
    expect(exam.questions[0]?.options[2]?.text).toBe('3. Close the file');
  });
});
