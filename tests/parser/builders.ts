import type { RawPage, RawTextItem } from '../../src/core/parser/types';

// Synthetic page layout helpers. All text in tests is made-up placeholder content.

export const PAGE_WIDTH = 600;
export const PAGE_HEIGHT = 800;

const FONT_SIZE = 10;
const LEADING = 14;
const CHAR_WIDTH = FONT_SIZE * 0.5;
const LEFT_X = 40;
const RIGHT_X = 320;
const TOP_Y = 700;

export function textItem(str: string, x: number, y: number, transform?: number[]): RawTextItem {
  return {
    str,
    x,
    y,
    width: str.length * CHAR_WIDTH,
    height: FONT_SIZE,
    transform: transform ?? [FONT_SIZE, 0, 0, FONT_SIZE, x, y],
  };
}

/** One item per line, stacked downward from `topY`. */
export function block(lines: string[], x: number, topY: number = TOP_Y): RawTextItem[] {
  return lines.map((line, i) => textItem(line, x, topY - i * LEADING));
}

/** Repeating header, footer page number, and a 45-degree watermark. */
function chrome(pageNumber: number): RawTextItem[] {
  return [
    textItem('Sample Practice Booklet - Confidential Draft', 40, 775),
    textItem(`Page ${pageNumber} of 3`, 280, 30),
    textItem('SAMPLE COPY', 150, 300, [8.5, 8.5, -8.5, 8.5, 150, 300]),
  ];
}

function page(pageNumber: number, items: RawTextItem[]): RawPage {
  return { pageNumber, width: PAGE_WIDTH, height: PAGE_HEIGHT, items: [...items, ...chrome(pageNumber)] };
}

/** Lines of one question: `N. stem` followed by `A)`..`E)` options. */
export function question(n: number, stem: string, options: string[]): string[] {
  return [`${n}. ${stem}`, ...options.map((text, i) => `${'ABCDE'[i]}) ${text}`)];
}

/** A generic five-option question with predictable text. */
export function sampleQuestion(n: number): string[] {
  const words = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'];
  return question(n, `Sample stem for question ${n}?`, words.map((w) => `${w} ${n}`));
}

export function twoColumnPage(pageNumber: number, left: string[], right: string[]): RawPage {
  return page(pageNumber, [...block(left, LEFT_X), ...block(right, RIGHT_X)]);
}

export function singleColumnPage(pageNumber: number, lines: string[], topY: number = TOP_Y): RawPage {
  return page(pageNumber, block(lines, LEFT_X, topY));
}

export function blankPage(pageNumber: number): RawPage {
  return page(pageNumber, []);
}

/**
 * Answer key page: heading, a numbers row over a letters row (10 per block),
 * then footnote lines. A '-' in `answers` leaves that letter cell empty.
 */
export function keyPage(pageNumber: number, answers: string, footnotes: string[] = []): RawPage {
  const items = [textItem('CEVAP ANAHTARI', 40, 700)];
  const perRow = 10;
  let y = 660;
  for (let start = 0; start < answers.length; start += perRow) {
    [...answers.slice(start, start + perRow)].forEach((letter, k) => {
      const x = 60 + k * 40;
      items.push(textItem(String(start + k + 1), x, y));
      if (letter !== '-') items.push(textItem(letter, x + 2, y - 16));
    });
    y -= 50;
  }
  items.push(...block(footnotes, 40, y - 10));
  return page(pageNumber, items);
}

/** Two question pages plus a key page: 9 questions, Q4 cancelled, Q9 updated D -> C. */
export function standardExamPages(): RawPage[] {
  return [
    twoColumnPage(
      1,
      ['Sample Practice Exam', ...sampleQuestion(1), ...sampleQuestion(2), ...sampleQuestion(3)],
      [...sampleQuestion(4), ...sampleQuestion(5), ...sampleQuestion(6)],
    ),
    twoColumnPage(2, [...sampleQuestion(7), ...sampleQuestion(8)], sampleQuestion(9)),
    keyPage(3, 'ABCDEABCD', ['9. Sorunun cevabı C olarak güncellenmiştir', '4. soru iptal edilmiştir']),
  ];
}
