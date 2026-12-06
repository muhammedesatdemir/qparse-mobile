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
