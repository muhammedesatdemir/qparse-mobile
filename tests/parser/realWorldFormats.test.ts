import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { findCompactKeyStart } from '../../src/core/parser/answerKey';
import { cropMargins } from '../../src/core/parser/filters';
import { PAGE_HEIGHT, singleColumnPage, textItem } from './builders';

/** `N )` question and `A )` option style, with fully synthetic text. */
const spaced = (n: number, stem: string, options: string[] = ['Alfa', 'Beta', 'Gama', 'Delta', 'Epsilon']): string[] => [
  `${n} ) ${stem}`,
  ...options.map((text, i) => `${'ABCDE'[i]} ) ${text}`),
];

describe('page margins', () => {
  const H = PAGE_HEIGHT;

  it('keeps a first line that starts at 94% of the page height', () => {
    const items = [textItem('2 ) first line', 40, H * 0.94), textItem('banner', 40, H * 0.97)];
    expect(cropMargins(items, H).map((i) => i.str)).toEqual(['2 ) first line']);
  });

  it('drops footer notices but keeps compact answer key lines in the footer band', () => {
    const items = [
      textItem('Synthetic notice about reuse', 40, H * 0.02),
      textItem('1-A-(100001) 2-B-(100002)', 40, H * 0.03),
      textItem('Sıra-Cevap-(Soruid)', 40, H * 0.035),
    ];
    expect(cropMargins(items, H).map((i) => i.str)).toEqual(['1-A-(100001) 2-B-(100002)', 'Sıra-Cevap-(Soruid)']);
  });

  it('parses a question whose first line sits at the top of page 2', () => {
    const exam = parseExam([
      singleColumnPage(1, spaced(1, 'Synthetic first question?')),
      singleColumnPage(2, spaced(2, 'Synthetic second question?'), H * 0.94),
    ]);
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2]);
    expect(exam.questions[1]?.text).toBe('Synthetic second question?');
  });
});

describe('spaced markers', () => {
  it('reads `1 )` questions and `A )` options, including a marker alone on its line', () => {
    const lines = [
      '1 ) First synthetic stem?',
      'A ) Alfa',
      'B ) Beta',
      'C )',
      'Proje',
      'D ) Delta',
      'E ) Epsilon',
      ...spaced(2, 'Second synthetic stem?'),
    ];
    const exam = parseExam([singleColumnPage(1, lines)]);
    expect(exam.questions).toHaveLength(2);
    expect(exam.questions[0]?.options.map((o) => o.text)).toEqual(['Alfa', 'Beta', 'Proje', 'Delta', 'Epsilon']);
    expect(exam.questions[0]?.warnings).toEqual([]);
  });

  it('still accepts the tight `1.` / `A)` style', () => {
    const exam = parseExam([singleColumnPage(1, ['1. Tight stem?', 'A) One', 'B) Two', '2. Next stem?', 'A) One', 'B) Two'])]);
    expect(exam.questions.map((q) => q.options.length)).toEqual([2, 2]);
  });
});

describe('inline solution and answer', () => {
  const lines = [
    ...spaced(1, 'Question with a solution?'),
    'Çözüm : <p>Birinci <strong>adım</strong> burada.<br/>İkinci adım<br />üçüncü adım.</p>',
    'Doğru cevap C şıkkıdır.',
    'Stray page note that must not leak',
    ...spaced(2, 'Question with lower-case solution?'),
    'çözüm: Tek satırlık açıklama.',
    'DOĞRU CEVAP B ŞIKKIDIR.',
    ...spaced(3, 'Question without a solution?'),
  ];
  const exam = parseExam([singleColumnPage(1, lines)]);

  it('moves the solution out of option E and cleans HTML', () => {
    const [q1, q2, q3] = exam.questions;
    expect(q1?.options[4]?.text).toBe('Epsilon');
    expect(q1?.explanation).toBe('Birinci adım burada.\nİkinci adım\nüçüncü adım.');
    expect(q2?.options[4]?.text).toBe('Epsilon');
    expect(q2?.explanation).toBe('Tek satırlık açıklama.');
    expect(q3?.explanation).toBeNull();
  });

  it('takes the correct option from the answer line and closes the block', () => {
    expect(exam.questions.map((q) => q.correctOption)).toEqual(['C', 'B', null]);
    expect(JSON.stringify(exam.questions[0])).not.toContain('Stray page note');
    expect(exam.metadata.hasAnswerKey).toBe(true);
    expect(exam.warnings).toEqual([]);
  });

  it('does not treat a numbered solution line as the next question', () => {
    const tricky = [
      ...spaced(1, 'First?'),
      'Çözüm : Önce hesaplanır,',
      '2. adım sonuçları birleştirir.',
      'Doğru cevap A şıkkıdır.',
      ...spaced(2, 'Second?'),
    ];
    const result = parseExam([singleColumnPage(1, tricky)]);
    expect(result.questions.map((q) => q.number)).toEqual([1, 2]);
    expect(result.questions[0]?.explanation).toBe('Önce hesaplanır, 2. adım sonuçları birleştirir.');
  });
});

describe('compact inline answer key', () => {
  const body = [
    ...spaced(1, 'First synthetic stem?'),
    ...spaced(2, 'Second synthetic stem?'),
    ...spaced(3, 'Third synthetic stem?'),
    'Sıra-Cevap-(Soruid) 1-A-(100001) 2-B-(100002)',
    '3-',
    'C-(100003)',
    '*Geri bildirim için örnek bir dipnot satırı',
  ];
  const exam = parseExam([singleColumnPage(1, body)]);

  it('reads entries even when the number and letter are split across lines', () => {
    expect(exam.questions.map((q) => q.correctOption)).toEqual(['A', 'B', 'C']);
    expect(exam.metadata.hasAnswerKey).toBe(true);
    expect(exam.warnings).toEqual([]);
  });

  it('keeps key and footnote lines out of the last option', () => {
    expect(exam.questions[2]?.options[4]?.text).toBe('Epsilon');
  });

  it('finds the key start with or without the header', () => {
    expect(findCompactKeyStart(['a', 'b', '1-A-(100001)'])).toBe(2);
    expect(findCompactKeyStart(['a', '9-', 'A-(100009)'])).toBe(1);
    expect(findCompactKeyStart(['1. Question', 'A) Option'])).toBe(-1);
  });

  it('lets footnote updates override compact entries and warns on inline disagreement', () => {
    const lines = [
      ...spaced(1, 'First?'),
      'Doğru cevap D şıkkıdır.',
      ...spaced(2, 'Second?'),
      '1-A-(100001) 2-B-(100002)',
      '2. Sorunun cevabı E olarak güncellenmiştir',
    ];
    const result = parseExam([singleColumnPage(1, lines)]);
    expect(result.questions[0]?.correctOption).toBe('A');
    expect(result.questions[0]?.warnings.join(' ')).toMatch(/inline answer D differs from answer key A/);
    expect(result.questions[1]).toMatchObject({ correctOption: 'E', isUpdated: true });
  });
});

describe('footer notices', () => {
  const H = PAGE_HEIGHT;
  const line = (str: string, y: number) => textItem(str, 40, y);

  it('drops the first line of a wrapped notice that starts just above the footer band', () => {
    const items = [
      line('E ) Last option of the page', 100),
      line('Synthetic reuse notice, first line', 36), // above 4% (32), but touches the notice below
      line('Synthetic reuse notice, second line', 24),
    ];
    expect(cropMargins(items, H).map((i) => i.str)).toEqual(['E ) Last option of the page']);
  });

  it('keeps body lines near the bottom when they are clearly separated from the footer', () => {
    const items = [line('E ) Option near the bottom', 60), line('Page 3', 24)];
    expect(cropMargins(items, H).map((i) => i.str)).toEqual(['E ) Option near the bottom']);
  });
});
