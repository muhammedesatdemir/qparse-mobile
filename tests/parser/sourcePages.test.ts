import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { bookletPageNumbers } from '../../src/core/parser/sourcePages';
import { blankPage, keyPage, sampleQuestion, standardExamPages, twoColumnPage } from './builders';

const booklet = (pageNumber: number) =>
  twoColumnPage(pageNumber, [1, 2, 3].flatMap(sampleQuestion), [4, 5, 6].flatMap(sampleQuestion));

describe('sourcePages', () => {
  it('separates question pages from the answer key page', () => {
    expect(parseExam(standardExamPages()).metadata.sourcePages).toEqual({ questions: [1, 2], answerKey: [3] });
  });

  it('lists only the first booklet and the key that was used', () => {
    const pages = [booklet(1), booklet(2), keyPage(3, 'ABCDEA'), keyPage(4, 'EDCBAE')];
    // Page 2 restarts numbering, so it is a second booklet.
    expect(parseExam(pages).metadata.sourcePages).toEqual({ questions: [1], answerKey: [3] });
  });

  it('keeps an unreadable page between question pages', () => {
    const pages = [booklet(1), blankPage(2), twoColumnPage(3, sampleQuestion(7), sampleQuestion(8)), keyPage(4, 'ABCDEABC')];
    expect(parseExam(pages).metadata.sourcePages).toEqual({ questions: [1, 2, 3], answerKey: [4] });
  });

  it('has no key pages without an answer key, and none at all without questions', () => {
    expect(parseExam([booklet(1)]).metadata.sourcePages).toEqual({ questions: [1], answerKey: [] });
    expect(bookletPageNumbers([1, 2], [[], []], 0, [])).toEqual([]);
  });
});
