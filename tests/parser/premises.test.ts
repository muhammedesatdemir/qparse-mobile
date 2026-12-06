import { describe, expect, it } from 'vitest';
import { cleanOptionNoise } from '../../src/core/parser/options';
import { formatStem } from '../../src/core/parser/premises';

const opt = (label: 'A' | 'B' | 'C' | 'D' | 'E', text: string) => ({ label, text });

describe('formatStem', () => {
  it('puts roman premises on separate lines and the closing sentence below', () => {
    const out = formatStem('I. Alpha one II. Bravo two III. Charlie three Yukarıda verilen ifadelerden hangileri doğrudur?');
    expect(out).toBe('I. Alpha one\nII. Bravo two\nIII. Charlie three\nYukarıda verilen ifadelerden hangileri doğrudur?');
  });

  it('keeps an intro sentence before the premises', () => {
    const out = formatStem('Consider these. I. Alpha. II. Bravo. Yukarıdaki ifadelerden hangisi doğrudur?');
    expect(out).toBe('Consider these.\nI. Alpha.\nII. Bravo.\nYukarıdaki ifadelerden hangisi doğrudur?');
  });

  it('splits a closing question that follows a full stop', () => {
    const out = formatStem('I. Alpha text. II. Bravo text. Which of these is right?');
    expect(out).toBe('I. Alpha text.\nII. Bravo text.\nWhich of these is right?');
  });

  it('handles arabic premises', () => {
    expect(formatStem('1. Alpha 2. Bravo Aşağıdakilerden hangisi doğrudur?')).toBe(
      '1. Alpha\n2. Bravo\nAşağıdakilerden hangisi doğrudur?',
    );
  });

  it('leaves normal stems untouched', () => {
    const stem = 'In 1960 a project with 15 computers was started. Which is its name?';
    expect(formatStem(stem)).toBe(stem);
  });

  it('needs at least two consecutive premises', () => {
    expect(formatStem('Part I. is about maps. Which is right?')).toBe('Part I. is about maps. Which is right?');
    expect(formatStem('Look at II. and V. only')).toBe('Look at II. and V. only');
  });
});

describe('cleanOptionNoise', () => {
  const base = [opt('A', 'Alpha'), opt('B', 'Bravo'), opt('C', 'Charlie'), opt('D', 'Delta')];

  it('drops a lone trailing letter on the last option', () => {
    expect(cleanOptionNoise([...base, opt('E', 'Echo words A')])[4]?.text).toBe('Echo words');
  });

  it('keeps legitimate lettered answers', () => {
    const lettered = [opt('A', 'Vitamin A'), opt('B', 'Vitamin B'), opt('C', 'Vitamin C'), opt('D', 'Vitamin D'), opt('E', 'Vitamin E')];
    expect(cleanOptionNoise(lettered)).toEqual(lettered);
  });

  it('leaves roman lists and single-word options alone', () => {
    const lists = [opt('A', 'I, II'), opt('B', 'II, III'), opt('C', 'A')];
    expect(cleanOptionNoise(lists)).toEqual(lists);
  });
});
