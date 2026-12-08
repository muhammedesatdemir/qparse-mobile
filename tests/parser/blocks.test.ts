import { describe, expect, it } from 'vitest';
import { parseExam, parseExamBlocks } from '../../src/core/parser';
import type { ParsedExam, RawPage } from '../../src/core/parser';
import { keyPage, sampleQuestion, singleColumnPage, standardExamPages, textItem, twoColumnPage } from './builders';

/** One page with a six-question test. */
const test6 = (pageNumber: number) =>
  twoColumnPage(pageNumber, [1, 2, 3].flatMap(sampleQuestion), [4, 5, 6].flatMap(sampleQuestion));

const stamped = (page: RawPage, stamp: string): RawPage => ({ ...page, items: [...page.items, textItem(stamp, 300, 730)] });

/** The letter on the heading line, like `CEVAP ANAHTARI   B Grubu`. */
const labelled = (page: RawPage, letter: string): RawPage => ({ ...page, items: [...page.items, textItem(`${letter} Grubu`, 300, 700)] });

const answers = (exam: ParsedExam): string => exam.questions.map((q) => q.correctOption ?? '-').join('');
const summary = (pages: RawPage[]) => parseExamBlocks(pages).map((exam) => [answers(exam), exam.metadata.sourcePages]);

describe('parseExamBlocks', () => {
  it('returns exactly the parseExam result for a single test', () => {
    expect(parseExamBlocks(standardExamPages())).toEqual([parseExam(standardExamPages())]);
  });

  it('pairs each unit test with the key printed after it', () => {
    const pages = [test6(1), keyPage(2, 'ABCDEA'), test6(3), keyPage(4, 'EDCBAE')];
    expect(summary(pages)).toEqual([
      ['ABCDEA', { questions: [1], answerKey: [2] }],
      ['EDCBAE', { questions: [3], answerKey: [4] }],
    ]);
  });

  it('pairs trailing keys by order when there is one per block', () => {
    const pages = [test6(1), test6(2), test6(3), keyPage(4, 'AAAAAA'), keyPage(5, 'BBBBBB'), keyPage(6, 'CCCCCC')];
    expect(summary(pages)).toEqual([
      ['AAAAAA', { questions: [1], answerKey: [4] }],
      ['BBBBBB', { questions: [2], answerKey: [5] }],
      ['CCCCCC', { questions: [3], answerKey: [6] }],
    ]);
  });

  it('pairs booklet keys by letter, whatever their order', () => {
    const pages = [
      stamped(test6(1), 'A Grubu'),
      stamped(test6(2), 'B Grubu'),
      labelled(keyPage(3, 'BBBBBB'), 'B'),
      labelled(keyPage(4, 'AAAAAA'), 'A'),
    ];
    expect(parseExamBlocks(pages).map(answers)).toEqual(['AAAAAA', 'BBBBBB']);
  });

  it('does not guess which block a lone trailing key belongs to', () => {
    const blocks = parseExamBlocks([test6(1), test6(2), keyPage(3, 'ABCDEA')]);
    expect(blocks.map(answers)).toEqual(['ABCDEA', '------']);
    expect(blocks[1]?.metadata.sourcePages).toEqual({ questions: [2], answerKey: [] });
  });

  it('leaves a page shared by two blocks out of both source maps', () => {
    const pages = [
      singleColumnPage(1, [1, 2, 3].flatMap(sampleQuestion)),
      singleColumnPage(2, [...sampleQuestion(4), ...[1, 2].flatMap(sampleQuestion)]),
      singleColumnPage(3, [3, 4].flatMap(sampleQuestion)),
    ];
    const blocks = parseExamBlocks(pages);
    expect(blocks.map((exam) => exam.questions.map((q) => q.number))).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]]);
    expect(blocks.map((exam) => exam.metadata.sourcePages?.questions)).toEqual([[1], [3]]);
  });

  it('ignores a restart too short to be a test', () => {
    const pages = [test6(1), keyPage(2, 'ABCDEA'), twoColumnPage(3, sampleQuestion(1), sampleQuestion(2))];
    expect(parseExamBlocks(pages)).toEqual([parseExam(pages)]);
  });
});
