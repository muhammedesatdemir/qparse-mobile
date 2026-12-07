import { describe, expect, it } from 'vitest';
import { findTextDefects, mergeOcr, parseExam } from '../../src/core/parser';
import type { RawPage, RawTextItem } from '../../src/core/parser';
import { KEY_HEADING_RE } from '../../src/core/parser/answerKey';
import { PAGE_HEIGHT, PAGE_WIDTH, keyPage, sampleQuestion, singleColumnPage, textItem } from './builders';

/** All text is made-up placeholder content. */

const page = (items: RawTextItem[], scanned = false): RawPage => ({ pageNumber: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, items, scanned });
const font = (str: string, x: number, y: number, fontName: string, width?: number): RawTextItem => ({
  ...textItem(str, x, y),
  fontName,
  ...(width === undefined ? {} : { width }),
});

/** Two columns; the left `A)` text uses a broken font whose reported widths reach into the right column. */
const left = [
  font('1.', 20, 600, 'bold'),
  font('Left stem of the sample?', 40, 600, 'body'),
  font('A)', 40, 580, 'label'),
  font('SFGó_', 55, 580, 'bad', 150),
  font('GNW', 211, 580, 'bad', 60),
  font('XF^óXó', 277, 580, 'bad', 120),
  font('B) Left bravo', 40, 566, 'body'),
  font('C) Left charlie', 40, 552, 'body'),
];
const right = [
  font('2.', 305, 600, 'bold'),
  font('Right stem of the sample?', 325, 600, 'body'),
  font('wrapped right stem line', 325, 581, 'body'),
  font('A) Right alfa', 325, 566, 'body'),
  font('B) Right bravo', 325, 552, 'body'),
  font('C) Right charlie', 325, 538, 'body'),
];
const broken = page([...left, ...right]);

/** OCR misreads everything it sees; only the broken run may take its text. */
const noisyOcr = page(
  [
    textItem('1. Lcft stern?', 20, 600),
    textItem('A) Mended option text', 40, 580.5),
    textItem('wrapped r1ght stem', 325, 581),
    textItem('B) Lcft brav0', 40, 566),
    textItem('A) R1ght alfa', 325, 566),
  ],
  true,
);

describe('item-level OCR replacement', () => {
  const [defect] = findTextDefects([broken]);
  if (!defect) throw new Error('expected a defect');

  it('gathers the broken font words of a line into one run that stays inside its column', () => {
    expect(defect.runs).toHaveLength(1);
    expect(defect.runs[0]?.items.map((i) => i.str)).toEqual(['SFGó_', 'GNW', 'XF^óXó']);
    expect(defect.runs[0]?.right).toBeLessThan(325);
  });

  it('keeps every readable item exactly as it was', () => {
    const merged = mergeOcr(broken, noisyOcr, defect);
    const readable = broken.items.filter((i) => i.fontName !== 'bad');
    for (const item of readable) expect(merged.items).toContain(item);
    expect(merged.items.filter((i) => i.source === 'ocr').map((i) => i.str)).toEqual(['Mended option text']);

    const exam = parseExam([merged]);
    expect(exam.questions[0]?.options.map((o) => o.text)).toEqual(['Mended option text', 'Left bravo', 'Left charlie']);
    expect(exam.questions[1]?.text).toBe('Right stem of the sample? wrapped right stem line');
  });

  it('never takes watermark text, tilted or oversized', () => {
    const tilted = textItem('SAMPLE MARK', 55, 580, [7, 7, -7, 7, 55, 580]);
    const tall = { ...textItem('SAMPLE MARK', 55, 560), height: 80 };
    expect(mergeOcr(broken, page([tilted, tall], true), defect)).toBe(broken);
  });

  it('keeps the original items when OCR has no line for the run', () => {
    expect(mergeOcr(broken, page([textItem('B) Lcft brav0', 40, 566)], true), defect)).toBe(broken);
  });
});

describe('quality gate on split and digit-bearing words', () => {
  const flagged = (items: RawTextItem[]) => findTextDefects([page(items)]).flatMap((d) => d.runs.flatMap((r) => r.items.map((i) => i.str)));

  it('judges touching pieces of one font as one word', () => {
    expect(flagged([font(')', 40, 400, 'bad', 9), font('JSLJ', 46, 400, 'bad')])).toEqual([')', 'JSLJ']);
  });

  it('flags a shifted word that contains a digit, but not formulas', () => {
    expect(flagged([font('5WTYJNS', 40, 400, 'bad')])).toEqual(['5WTYJNS']);
    expect(flagged([font('C6H12O6', 40, 400, 'f'), font('2NaOH', 140, 400, 'f'), font('MP3', 240, 400, 'f')])).toEqual([]);
  });
});

describe('booklet answer key headings', () => {
  const labelled = (n: number, answers: string, letter: string): RawPage => {
    const key = keyPage(n, answers);
    const items = key.items.map((item) => (item.str === 'CEVAP ANAHTARI' ? textItem(`${letter} Grubu Cevap Anahtarı`, 40, 700) : item));
    return { ...key, items: [...items, textItem('SAMPLE SUBJECT TITLE', 40, 720)] };
  };

  it.each(['A Grubu Cevap Anahtarı', 'B KİTAPÇIĞI CEVAP ANAHTARI', 'Cevap Anahtarı'])('recognises "%s"', (heading) => {
    expect(KEY_HEADING_RE.test(heading)).toBe(true);
  });

  it('matches every question to booklet A and keeps the key page title out of the options', () => {
    const questions = (n: number) => singleColumnPage(n, [1, 2, 3, 4].flatMap(sampleQuestion));
    const exam = parseExam([questions(1), labelled(2, 'ABCD', 'A'), questions(3), labelled(4, 'DCBA', 'B')]);
    expect(exam.questions.map((q) => q.correctOption).join('')).toBe('ABCD');
    expect(exam.questions[3]?.options[4]?.text).toBe('Echo 4');
  });
});
