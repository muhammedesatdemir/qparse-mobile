import { describe, expect, it } from 'vitest';
import { findTextDefects, mergeOcr, parseExam } from '../../src/core/parser';
import type { RawPage, RawTextItem } from '../../src/core/parser';
import { measureText } from '../../src/core/parser/readability';
import { repairWithOcr } from '../../src/pdf/ocrRepair';
import { PAGE_HEIGHT, PAGE_WIDTH, block, keyPage, sampleQuestion, singleColumnPage, textItem } from './builders';

/** All text is made-up placeholder content. */

/** Imitates a broken `ToUnicode` map: lowercase letters after the first character come out shifted. */
const shifted = (text: string): string =>
  text.replace(/(?<=\S)[a-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 27));

const page = (items: RawTextItem[], pageNumber = 1): RawPage => ({ pageNumber, width: PAGE_WIDTH, height: PAGE_HEIGHT, items });
const font = (item: RawTextItem, fontName: string): RawTextItem => ({ ...item, fontName });
const texts = (pages: RawPage[]) => parseExam(pages).questions.map((q) => q.options.map((o) => o.text));

describe('text quality gate', () => {
  it.each(['Denge', 'Anaerobik egzersiz', 'Sessiz harfler', 'Kardiyovasküler dayanıklılık', 'Sosyal rehabilitasyon'])(
    'flags the shifted form of "%s"',
    (clean) => {
      const score = measureText(shifted(clean));
      expect(score.suspicious / score.letters).toBeGreaterThanOrEqual(0.5);
    },
  );

  it.each([
    'Aşağıdakilerden hangisi doğrudur?',
    'Türkçe şiir, çiğ köfte ve ığdır örnekleri',
    'Kâğıt üzerinde (osteoporoz) madde/bileşik oranı %50’dir.',
    'I, II ve III',
    'A) TCP/IP, HTML ve DNA',
    "The strength of the world's e-mail system",
    'H2SO4 + 2NaOH',
    'www.example.org',
  ])('leaves readable text alone: %s', (clean) => {
    expect(findTextDefects([page([textItem(clean, 40, 400)])])).toEqual([]);
  });

  it('reports only the broken blocks of a page', () => {
    const good = font(textItem('B) Bravo secenek', 40, 380), 'f1');
    const bad = font(textItem(shifted('Denge egzersizi'), 55, 400), 'f2');
    const [defect] = findTextDefects([page([textItem('A)', 40, 400), bad, good])]);
    expect(defect?.runs.map((run) => run.items)).toEqual([[bad]]);
  });

  it('flags an option marker that has no text, but not wrapped text', () => {
    expect(findTextDefects([page(block(['A)', 'B) Bravo', 'C) Charlie'], 40))])[0]?.runs).toHaveLength(1);
    const wrapped = [textItem('A)', 40, 400), textItem('wrapped option text', 55, 386)];
    expect(findTextDefects([page(wrapped)])).toEqual([]);
  });
});

describe('OCR repair', () => {
  const broken = page([
    textItem('1. Sample stem?', 40, 600),
    textItem('A)', 40, 580),
    font(textItem(shifted('Denge egzersizi'), 55, 580), 'f2'),
    textItem('B) Bravo', 40, 560),
  ]);
  const ocr: RawPage = {
    ...page([textItem('1. Sample stem?', 40, 600), textItem('A) Denge egzersizi', 40, 581), textItem('B) Bravvo', 40, 560)]),
    scanned: true,
  };

  it('replaces the unreadable region and keeps the rest of the text layer', () => {
    const [defect] = findTextDefects([broken]);
    if (!defect) throw new Error('expected a defect');
    const merged = mergeOcr(broken, ocr, defect);
    expect(texts([merged])).toEqual([['Denge egzersizi', 'Bravo']]);
    expect(merged.items.filter((i) => i.source === 'ocr')).toHaveLength(1);
  });

  it('reads only defective pages and keeps the original when OCR fails', async () => {
    const asked: number[] = [];
    const fine = page([textItem('Readable line of text', 40, 400)], 2);
    const out = await repairWithOcr([broken, fine], async (n) => {
      asked.push(n);
      return ocr;
    });
    expect(asked).toEqual([1]);
    expect(out[1]).toBe(fine);
    expect(await repairWithOcr([broken], async () => Promise.reject(new Error('no engine')))).toEqual([broken]);
  });
});

describe('spatial reading order', () => {
  const items = [
    ...block([...sampleQuestion(1), ...sampleQuestion(2)], 40),
    ...block([...sampleQuestion(3), ...sampleQuestion(4)], 320),
  ];
  /** Deterministic shuffle: stream order must not matter. */
  const scrambled = items
    .map((item, i) => ({ item, order: (i * 17) % items.length }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.item);

  it('reads left then right column from a scrambled stream', () => {
    const exam = parseExam([page(scrambled)]);
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(exam.questions[1]?.options[4]?.text).toBe('Echo 2');
  });

  it('keeps columns apart when one stray item crosses the gutter', () => {
    const stray = { ...textItem('stray', 230, 420), width: 120 };
    const exam = parseExam([page([...scrambled, stray])]);
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(exam.questions[2]?.text).toBe('Sample stem for question 3?');
  });
});

describe('running headers and footers', () => {
  /** A notice above the fixed footer band, which only repetition can identify. */
  const notice = (n: number) => [
    textItem('Made-up legal notice for this synthetic booklet', 40, 70),
    textItem('Reuse of any part is not allowed.', 40, 58),
    textItem(`${n}`, 295, 46),
  ];
  const exam = (n: number, numbers: number[]) => page([...block(numbers.flatMap(sampleQuestion), 40), ...notice(n)], n);

  it('removes blocks repeated across pages instead of gluing them to an option', () => {
    const options = texts([exam(1, [1, 2]), exam(2, [3, 4])]);
    expect(options.map((o) => o[4])).toEqual(['Echo 1', 'Echo 2', 'Echo 3', 'Echo 4']);
  });

  it('keeps identical options that share a position on two pages', () => {
    const at = (n: number) => page(block([`${n}. Stem ${n}?`, 'A) Same', 'B) Same'], 40, 90), n);
    expect(texts([at(1), at(2)])).toEqual([['Same', 'Same'], ['Same', 'Same']]);
  });
});

describe('booklet segmentation', () => {
  const booklet = (n: number) => singleColumnPage(n, [1, 2, 3, 4].flatMap(sampleQuestion));
  const answers = (pages: RawPage[]) => parseExam(pages).questions.map((q) => q.correctOption).join('');

  it('imports only the first booklet and its key when numbering restarts after a key', () => {
    const pages = [booklet(1), keyPage(2, 'ABCD'), booklet(3), keyPage(4, 'DCBA')];
    expect(parseExam(pages).questions).toHaveLength(4);
    expect(answers(pages)).toBe('ABCD');
    expect(texts(pages)[3]?.[4]).toBe('Echo 4');
  });

  it('splits booklets that have no key between them', () => {
    const second = booklet(2);
    const pages = [booklet(1), { ...second, items: [...second.items, textItem('Second synthetic booklet', 40, 730)] }];
    const exam = parseExam(pages);
    expect(exam.questions).toHaveLength(4);
    expect(exam.questions[3]?.options[4]?.text).toBe('Echo 4');
    expect(exam.warnings).toContain('Only the first booklet was imported.');
  });
});

describe('numbering resynchronization', () => {
  const exam = (...parts: string[][]) => parseExam([singleColumnPage(1, parts.flat())]);

  it('continues after an unreadable question', () => {
    const result = exam(sampleQuestion(1), sampleQuestion(3), sampleQuestion(4));
    expect(result.questions.map((q) => q.number)).toEqual([1, 3, 4]);
    expect(result.warnings).toContain('Question 2 could not be read.');
  });

  it('skips a cancelled question without options and keeps it out of the previous one', () => {
    const result = exam(sampleQuestion(1), ['2. Bu soru iptal edilmiştir.'], sampleQuestion(3));
    expect(result.questions.map((q) => q.number)).toEqual([1, 3]);
    expect(result.questions[0]?.options[4]?.text).toBe('Echo 1');
  });
});
