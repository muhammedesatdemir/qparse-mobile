import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import {
  blankPage,
  keyPage,
  question,
  sampleQuestion,
  singleColumnPage,
  standardExamPages,
  twoColumnPage,
} from './builders';

describe('standard two-column exam', () => {
  const exam = parseExam(standardExamPages());

  it('reads questions in column order across pages', () => {
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(exam.title).toBe('Sample Practice Exam');
    const q3 = exam.questions[2];
    expect(q3?.options.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(q3?.options[4]?.text).toBe('Echo 3'); // right column must not leak into the left one
    expect(exam.questions[3]?.text).toBe('Sample stem for question 4?');
  });

  it('removes watermark, header and footer text', () => {
    const everything = exam.questions
      .flatMap((q) => [q.text, ...q.options.map((o) => o.text)])
      .join(' ');
    expect(everything).not.toMatch(/SAMPLE COPY|Booklet|Page \d/);
    expect(exam.warnings).toEqual([]);
  });
});

describe('numbers inside question text', () => {
  const left = [
    '1. Sample process has three phases. The',
    '2. aşama tamamlandığında hangisi doğrudur?',
    '1923. yılındaki kayıt örnek amaçlıdır.',
    'I. First made-up statement',
    'II. Second made-up statement',
    'III. Third made-up statement',
    'IV. Fourth made-up statement',
    'A) Only I',
    'B) I and II',
    'C) II and III',
    'D) I, II and III',
    'E) I, II, III and IV',
    ...question(2, 'Which phase is described below?', ['Phase one', 'Phase two']).slice(0, 3),
    'C) Phase three, which only ends when the',
    '3. aşama sonunda tamamlanır.',
    'D) Phase four',
    'E) Phase five',
  ];
  const right = [
    '3. Which sample statement is correct?',
    'A) Alpha',
    'B) Bravo',
    'C) Charlie',
    'D) Delta',
    'E) Echo, as noted in the',
    '4. aşama başlangıcında belirtilmiştir.',
    ...question(4, 'Final sample question in this set?', ['One', 'Two', 'Three', 'Four', 'Five']),
  ];
  const exam = parseExam([twoColumnPage(1, left, right)]);

  it('does not start questions at in-text numbers or Roman numeral premises', () => {
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    const q1 = exam.questions[0];
    expect(q1?.text).toContain('2. aşama tamamlandığında hangisi doğrudur?');
    expect(q1?.text).toContain('1923. yılındaki kayıt');
    expect(q1?.text).toContain('IV. Fourth made-up statement');
    expect(q1?.options.map((o) => o.text)).toEqual([
      'Only I',
      'I and II',
      'II and III',
      'I, II and III',
      'I, II, III and IV',
    ]);
  });

  it('keeps a numbered wrap line inside the option it belongs to', () => {
    expect(exam.questions[1]?.options[2]?.text).toBe(
      'Phase three, which only ends when the 3. aşama sonunda tamamlanır.',
    );
    expect(exam.questions[2]?.options[4]?.text).toBe(
      'Echo, as noted in the 4. aşama başlangıcında belirtilmiştir.',
    );
    expect(exam.questions.flatMap((q) => q.warnings)).toEqual([]);
  });
});

describe('Turkish characters', () => {
  const left = [
    ...question(1, 'Işık kaynağı olarak hangisi seçilmiştir?', ['Güneş', 'Çığ', 'İğne', 'Öğrenci', 'Şişe']),
    ...question(2, 'Hangisi bir meyve türü değildir?', ['Çilek', 'Ağaç', 'Şeftali', 'Üzüm', 'Ördek']),
  ];
  const right = question(3, 'İstanbul hangi bölgede yer alır?', [
    'Marmara',
    'Ege',
    'Karadeniz',
    'İç Anadolu',
    'Güneydoğu Anadolu',
  ]);
  const exam = parseExam([twoColumnPage(1, left, right), keyPage(2, 'AEA')]);

  it('preserves ğ ü ş ı İ ö ç in text and options', () => {
    expect(exam.questions[0]?.text).toBe('Işık kaynağı olarak hangisi seçilmiştir?');
    expect(exam.questions[0]?.options.map((o) => o.text)).toEqual(['Güneş', 'Çığ', 'İğne', 'Öğrenci', 'Şişe']);
    expect(exam.questions[1]?.options[4]?.text).toBe('Ördek');
    expect(exam.questions[2]?.text).toBe('İstanbul hangi bölgede yer alır?');
    expect(exam.questions[2]?.options[3]?.text).toBe('İç Anadolu');
  });

  it('matches the answer key', () => {
    expect(exam.questions.map((q) => q.correctOption)).toEqual(['A', 'E', 'A']);
  });
});

describe('answer key table and footnotes', () => {
  const exam = parseExam(standardExamPages());

  it('matches answers by column alignment', () => {
    const answers = exam.questions.map((q) => q.correctOption);
    expect(answers).toEqual(['A', 'B', 'C', null, 'E', 'A', 'B', 'C', 'C']);
    expect(exam.metadata.hasAnswerKey).toBe(true);
  });

  it('applies the update footnote', () => {
    const q9 = exam.questions[8];
    expect(q9?.isUpdated).toBe(true);
    expect(q9?.correctOption).toBe('C');
  });

  it('applies the cancellation footnote', () => {
    const q4 = exam.questions[3];
    expect(q4?.isCancelled).toBe(true);
    expect(q4?.correctOption).toBeNull();
    expect(exam.questions[0]?.isCancelled).toBe(false);
  });

  it('reads answer keys that wrap onto a second row block', () => {
    const lines = Array.from({ length: 12 }, (_, i) => sampleQuestion(i + 1));
    const pages = [
      twoColumnPage(1, lines.slice(0, 3).flat(), lines.slice(3, 6).flat()),
      twoColumnPage(2, lines.slice(6, 9).flat(), lines.slice(9, 12).flat()),
      keyPage(3, 'ABCDEABCDEAB'),
    ];
    const exam12 = parseExam(pages);
    expect(exam12.questions[10]?.correctOption).toBe('A');
    expect(exam12.questions[11]?.correctOption).toBe('B');
  });
});

describe('single-column fallback', () => {
  const lines = [
    ...question(1, 'This synthetic stem is deliberately long to fill the page width.', [
      'First long option that is deliberately written to run across the page',
      'Second option',
      'Third option',
    ]),
    ...question(2, 'Another synthetic stem that is deliberately long for this page.', ['Yes', 'No']),
  ];
  const exam = parseExam([singleColumnPage(1, lines), keyPage(2, 'BA')]);

  it('parses pages without a gutter in plain top-to-bottom order', () => {
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2]);
    expect(exam.questions[0]?.options).toHaveLength(3);
    expect(exam.questions[1]?.correctOption).toBe('A');
  });
});

describe('degraded input never throws', () => {
  it('handles no pages and blank pages', () => {
    expect(parseExam([]).warnings).toContain('No questions were found.');
    const blank = parseExam([blankPage(1)]);
    expect(blank.questions).toEqual([]);
    expect(blank.title).toBeNull();
    expect(blank.warnings.join(' ')).toMatch(/No questions/);
  });

  it('warns about a missing option and a key letter that does not exist', () => {
    const broken = [
      '2. Question with a missing option?',
      'A) Alpha 2',
      'B) Bravo 2',
      'D) Delta 2',
      'E) Echo 2',
    ];
    const exam = parseExam([
      twoColumnPage(1, [...sampleQuestion(1), ...broken], [...sampleQuestion(3)]),
      keyPage(2, 'ADA'),
    ]);
    const q2 = exam.questions[1];
    expect(q2?.options.map((o) => o.label)).toEqual(['A', 'B']);
    expect(q2?.warnings.join(' ')).toMatch(/2 of 5 options/);
    expect(q2?.warnings.join(' ')).toMatch(/correct option D is not among/);
    expect(exam.questions[0]?.warnings).toEqual([]);
  });

  it('returns questions with a warning when the answer key is missing', () => {
    const exam = parseExam([twoColumnPage(1, sampleQuestion(1), sampleQuestion(2))]);
    expect(exam.questions).toHaveLength(2);
    expect(exam.metadata.hasAnswerKey).toBe(false);
    expect(exam.warnings.join(' ')).toMatch(/Answer key not found/);
    expect(exam.questions.every((q) => q.correctOption === null)).toBe(true);
  });

  it('warns about missing and surplus answer key entries', () => {
    const exam = parseExam([twoColumnPage(1, sampleQuestion(1), sampleQuestion(2)), keyPage(2, 'A-C')]);
    expect(exam.questions[1]?.correctOption).toBeNull();
    expect(exam.questions[1]?.warnings.join(' ')).toMatch(/no answer key entry/);
    expect(exam.warnings.join(' ')).toMatch(/question 3, which was not parsed/);
  });
});
