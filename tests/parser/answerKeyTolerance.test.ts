import { describe, expect, it } from 'vitest';
import { parseAnswerKey } from '../../src/core/parser/answerKey';
import { textItem } from './builders';

/** Synthetic key cells only. Text height is 10, so one "height" is 10 units. */

const answers = (items: ReturnType<typeof textItem>[]): string => {
  const { key } = parseAnswerKey([items]);
  return [...key.answers.entries()].sort((a, b) => a[0] - b[0]).map(([n, l]) => `${n}${l}`).join(' ');
};

describe('glued letter blocks', () => {
  it('puts each letter of a glued block under the number it belongs to, even when the box is shifted', () => {
    // Numbers 1 and 2 sit 40 apart; the OCR box "BE" is shifted 12 to the right of them.
    const items = [textItem('1', 100, 700), textItem('2', 140, 700), { ...textItem('BE', 112, 680), width: 40 }];
    expect(answers(items)).toBe('1B 2E');
  });

  it('keeps even spreading when the count of numbers under the block does not match', () => {
    const items = [textItem('1', 100, 700), textItem('2', 140, 700), textItem('3', 180, 700), { ...textItem('BE', 100, 680), width: 40 }];
    expect(answers(items)).toBe('1B 2E');
  });

  it('reads a glued block with separators', () => {
    const items = [textItem('4', 100, 700), textItem('5', 140, 700), { ...textItem('C|E', 100, 680), width: 50 }];
    expect(answers(items)).toBe('4C 5E');
  });
});

describe('drifting rows', () => {
  it('picks up a letter that drifted far below and sideways when it is the nearest candidate', () => {
    const items = [
      textItem('1', 100, 700),
      textItem('2', 200, 700),
      textItem('A', 102, 690),
      // Drifted 9 heights down and 4 heights sideways: outside the strict pass, inside the relaxed one.
      textItem('C', 240, 610),
    ];
    expect(answers(items)).toBe('1A 2C');
  });

  it('does not take a letter that belongs closer to another number', () => {
    const items = [
      textItem('1', 100, 700),
      textItem('2', 200, 700),
      textItem('B', 205, 690),
      // Far below and nearer to number 2's column than to number 1's: number 1 must stay open.
      textItem('D', 190, 610),
    ];
    expect(answers(items)).toBe('2B');
  });

  it('never matches a letter more than the relaxed limit below its number', () => {
    const items = [textItem('1', 100, 700), textItem('A', 100, 500), textItem('2', 300, 700), textItem('note', 400, 500)];
    expect(answers(items)).toBe('');
  });
});

describe('rows read as whole lines', () => {
  const wide = (str: string, x: number, y: number, width: number) => ({ ...textItem(str, x, y), width });

  it('pairs a numbers line with a letters line by position, whatever the x spacing', () => {
    // 10 cells; the OCR boxes have different widths so even spreading would misalign the cells.
    const items = [wide('1 2 3 4 5 6 7 8 9 10', 60, 700, 190), wide('B C A D E A B C D E', 80, 680, 260)];
    expect(answers(items)).toBe('1B 2C 3A 4D 5E 6A 7B 8C 9D 10E');
  });

  it('reads two stacked blocks (1-10 and 11-20)', () => {
    const items = [
      wide('1 2 3 4 5', 60, 700, 120),
      wide('A B C D E', 60, 680, 120),
      wide('6 7 8 9 10', 60, 640, 130),
      wide('E D C B A', 60, 620, 130),
    ];
    expect(answers(items)).toBe('1A 2B 3C 4D 5E 6E 7D 8C 9B 10A');
  });

  it('repairs a garbled number token from the counting sequence', () => {
    const items = [wide('1 2 3 l4 5 6', 60, 700, 150), wide('A B C D E A', 60, 680, 150)];
    expect(answers(items)).toBe('1A 2B 3C 4D 5E 6A');
  });

  it('skips a letters row whose count does not match, and falls back to positions', () => {
    const items = [textItem('1', 100, 700), textItem('2', 140, 700), textItem('3', 180, 700), wide('A B', 100, 680, 80)];
    expect(answers(items)).not.toContain('3');
  });

  it('reads number and letter side by side on one row', () => {
    const items = [textItem('1', 60, 700), textItem('B', 90, 700), textItem('2', 60, 680), textItem('D', 90, 680)];
    expect(answers(items)).toBe('1B 2D');
  });

  it('does not let a side-by-side letter jump to the next row', () => {
    const items = [textItem('1', 60, 700), textItem('2', 60, 680), textItem('D', 90, 680)];
    expect(answers(items)).toBe('2D');
  });
});

describe('row-grouped table cells (number row above letter row)', () => {
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const letters = ['C', 'E', 'A', 'D', 'B', 'C', 'A', 'E', 'D', 'B'];

  it('pairs every cell of a clean two-row table, including 2, 4 and 9', () => {
    const items = [
      ...numbers.map((n, i) => textItem(String(n), 60 + i * 45, 700)),
      ...letters.map((l, i) => textItem(l, 60 + i * 45, 680)),
    ];
    expect(answers(items)).toBe(numbers.map((n, i) => `${n}${letters[i]}`).join(' '));
  });

  it('is not thrown off by items listed in a different order than the table reads', () => {
    const items = [
      ...numbers.map((n, i) => textItem(String(n), 60 + i * 45, 700)),
      ...letters.map((l, i) => textItem(l, 60 + i * 45, 680)),
    ].reverse();
    expect(answers(items)).toBe(numbers.map((n, i) => `${n}${letters[i]}`).join(' '));
  });
});

describe('doubled letter reads', () => {
  const rowItems = (cells: string[], y: number) => cells.map((cell, i) => textItem(cell, 60 + i * 45, y));

  it('reads `Cc` as a single C in a row of letters', () => {
    const numbers = rowItems(['1', '2', '3', '4', '5', '6', '7', '8'], 700);
    const letters = rowItems(['D', 'Cc', 'B', 'Cc', 'D', 'B', 'E', 'A'], 680);
    expect(answers([...numbers, ...letters])).toBe('1D 2C 3B 4C 5D 6B 7E 8A');
  });

  it('keeps a same-case pair as two cells', () => {
    const items = [textItem('4', 100, 700), textItem('5', 140, 700), { ...textItem('BB', 100, 680), width: 50 }];
    expect(answers(items)).toBe('4B 5B');
  });
});

describe('fused neighbouring numbers', () => {
  const letters = 'CDBECDACADEBDACEBABE'.split('');
  const cells = (texts: string[], y: number) => texts.map((t, i) => textItem(t, 40 + i * 28, y));

  it('splits `1920` into 19 and 20 and keeps every answer', () => {
    const numbers = [...Array.from({ length: 18 }, (_, i) => String(i + 1)), '1920'];
    const text = answers([...cells(numbers, 700), ...cells(letters, 680)]);
    expect(text.split(' ')).toHaveLength(20);
    expect(text).toContain('18A 19B 20E');
  });

  it('leaves a lone year alone', () => {
    const numbers = [...Array.from({ length: 5 }, (_, i) => String(i + 1)), '2025'];
    expect(answers([...cells(numbers, 700), ...cells(letters.slice(0, 6), 680)])).not.toContain('20');
  });

  it('does not turn a year after 19 into two numbers', () => {
    const numbers = [...Array.from({ length: 19 }, (_, i) => String(i + 1)), '2026'];
    const text = answers([...cells(numbers, 700), ...cells(letters, 680)]);
    // The garbled token is repaired as one cell (20); it is never split into 20 and 26.
    expect(text.split(' ')).toHaveLength(20);
    expect(text).not.toContain('26');
  });
});
