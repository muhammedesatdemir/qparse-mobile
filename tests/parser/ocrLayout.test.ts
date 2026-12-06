import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import type { RawPage, RawTextItem } from '../../src/core/parser';
import { splitColumns } from '../../src/core/parser/columns';
import { filterPageItems } from '../../src/core/parser/filters';
import { PAGE_HEIGHT, PAGE_WIDTH, block, sampleQuestion, textItem, twoColumnPage } from './builders';

/** Synthetic OCR layouts only; all text is made-up placeholder content. */

/** A full-width banner (58% of the page: narrower than the old 60% cut-off) that crosses the middle. */
const banner = (text: string, y: number): RawTextItem => ({ ...textItem(text, 126, y), width: 348 });

function columnPage(extra: RawTextItem[], scanned: boolean): RawPage {
  const left = [...sampleQuestion(1), ...sampleQuestion(2)];
  const right = [...sampleQuestion(3), ...sampleQuestion(4)];
  return {
    pageNumber: 1,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    items: [...block(left, 40), ...block(right, 320), ...extra],
    scanned,
  };
}

describe('column detection with titles and notices across the middle', () => {
  it('still finds the gutter when a header and a footer cross the middle axis', () => {
    const left = block(sampleQuestion(1), 40);
    const right = block(sampleQuestion(2), 320);
    const header = banner('Practice booklet title', 730);
    const footer = banner('Made-up legal notice line', 60);
    const groups = splitColumns([...left, ...right, header, footer], PAGE_WIDTH, PAGE_HEIGHT);
    expect(groups).toHaveLength(4);
    expect(groups[0]).toEqual([header]);
    expect(groups[3]).toEqual([footer]);
    expect(groups[1]?.every((item) => item.x < 300)).toBe(true);
    expect(groups[2]?.every((item) => item.x >= 300)).toBe(true);
  });

  it('keeps questions apart instead of reading the two columns as one', () => {
    const { questions } = parseExam([columnPage([banner('Practice booklet title', 730)], true)]);
    expect(questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(questions[1]?.options[4]?.text).toBe('Echo 2');
    expect(questions[2]?.text).toBe('Sample stem for question 3?');
  });
});

describe('scanned footer band', () => {
  const notice = banner('Made-up legal notice, all rights reserved', 40);

  it('drops a notice sitting at 5% of the height on scanned pages', () => {
    const { questions } = parseExam([columnPage([notice], true)]);
    expect(questions[3]?.options[4]?.text).toBe('Echo 4');
  });

  it('keeps the digital footer band unchanged (4%) for text-layer pages', () => {
    const { questions } = parseExam([columnPage([notice], false)]);
    expect(questions[3]?.options[4]?.text).toContain('legal notice');
  });

  it('still keeps compact answer key lines in the scanned footer band', () => {
    const page: RawPage = { pageNumber: 1, width: 600, height: 800, items: [textItem('1-A-(100001)', 40, 40), textItem('page 3', 40, 38)], scanned: true };
    expect(filterPageItems(page).map((item) => item.str)).toEqual(['1-A-(100001)']);
  });
});

/** Answer key page whose cells drift up and down like an OCR result. */
function driftingKey(withHeading: boolean): RawPage {
  const answers = 'BADCEABDCE';
  const items: RawTextItem[] = withHeading ? [textItem('CEVAP ANAHTARI', 40, 700)] : [];
  [...answers].forEach((letter, k) => {
    const x = 40 + k * 50;
    items.push(textItem(String(k + 1), x, 660 + (k % 2 === 0 ? -4 : 4)));
    items.push(textItem(letter, x + 2, 640 + ((k % 3) - 1) * 3));
  });
  return { pageNumber: 2, width: PAGE_WIDTH, height: PAGE_HEIGHT, items, scanned: true };
}

function questionsPage(): RawPage {
  const left = [1, 2, 3, 4, 5].flatMap(sampleQuestion);
  const right = [6, 7, 8, 9, 10].flatMap(sampleQuestion);
  return twoColumnPage(1, left, right);
}

const answersOf = (pages: RawPage[]) => parseExam(pages).questions.map((q) => q.correctOption).join('');

describe('answer key read by position', () => {
  it('matches each number to the letter below it even when the rows drift', () => {
    expect(answersOf([questionsPage(), driftingKey(true)])).toBe('BADCEABDCE');
  });

  it('recognises a heading-less grid of numbers and letters as the key', () => {
    const exam = parseExam([questionsPage(), driftingKey(false)]);
    expect(exam.questions).toHaveLength(10);
    expect(exam.questions.map((q) => q.correctOption).join('')).toBe('BADCEABDCE');
  });

  it('reads whole-pair cells such as "1 D" under a decorated heading', () => {
    const pairs = ['1 C', '2-B', '3.A', '4 E', '5 D'].map((text, i) => textItem(text, 40 + i * 60, 660));
    const page: RawPage = { pageNumber: 2, width: PAGE_WIDTH, height: PAGE_HEIGHT, items: [textItem('(Cevap Anahtarı)', 40, 700), ...pairs] };
    const first = twoColumnPage(1, [...sampleQuestion(1), ...sampleQuestion(2), ...sampleQuestion(3)], [...sampleQuestion(4), ...sampleQuestion(5)]);
    expect(answersOf([first, page])).toBe('CBAED');
  });

  it('does not mistake a normal question page for a key grid', () => {
    const exam = parseExam([questionsPage()]);
    expect(exam.questions).toHaveLength(10);
    expect(exam.warnings.join(' ')).toContain('Answer key not found');
  });
});
