import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { cleanOptionNoise, finalizeOptions, repairRomanOption, splitEmbeddedOptions } from '../../src/core/parser/options';
import { formatStem } from '../../src/core/parser/premises';
import { singleColumnPage } from './builders';

/** Synthetic OCR damage only; all text is made-up placeholder content. */

const opt = (label: 'A' | 'B' | 'C' | 'D' | 'E', text: string) => ({ label, text });

describe('options fused into the previous one', () => {
  it('cuts `C ... D) ... E) ...` out of option B (bare C, explicit D and E)', () => {
    const out = splitEmbeddedOptions([opt('A', 'Alpha one'), opt('B', 'Bravo two C Charlie three D) Delta four E) Echo five')]);
    expect(out.map((o) => `${o.label}:${o.text}`)).toEqual(['A:Alpha one', 'B:Bravo two', 'C:Charlie three', 'D:Delta four', 'E:Echo five']);
  });

  it('accepts lower-case and spaced markers', () => {
    const out = splitEmbeddedOptions([opt('A', 'Alpha'), opt('B', 'Bravo c) Charlie D ) Delta e) Echo')]);
    expect(out.map((o) => o.text)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']);
  });

  it('does not treat a bare letter as an option unless a later marker confirms it', () => {
    const options = [opt('A', 'Alpha'), opt('B', 'Vitamin C is needed')];
    expect(splitEmbeddedOptions(options)).toEqual(options);
  });

  it('leaves a complete option list alone', () => {
    const options = ['A', 'B', 'C', 'D', 'E'].map((l) => opt(l as 'A', `Text ${l}`));
    expect(splitEmbeddedOptions(options)).toEqual(options);
  });

  it('works end to end when OCR delivers the fused tail on one line', () => {
    const lines = [
      '1. Which one is right?',
      'A) Alpha one',
      'B) Bravo two C Charlie three D) Delta four E) Echo five',
    ];
    const exam = parseExam([singleColumnPage(1, lines)]);
    expect(exam.questions[0]?.options.map((o) => o.text)).toEqual(['Alpha one', 'Bravo two', 'Charlie three', 'Delta four', 'Echo five']);
    expect(exam.questions[0]?.warnings).toEqual([]);
  });
});

describe('Roman numeral options', () => {
  it('repairs look-alike characters in a pure Roman list', () => {
    expect(repairRomanOption('|| -| - 1|| - V')).toBe('II -I - III - V');
    expect(repairRomanOption('I, Il ve II')).toBe('I, II ve II');
    expect(repairRomanOption('|-||- || -V')).toBe('I-II- II -V');
  });

  it('keeps clean lists and ordinary text untouched', () => {
    for (const text of ['I, II ve III', 'I-II-III-IV-V', 'IV - V', 'Yalnız IV', 'Il Capitano', '1', '1, 2', 'Bilgi 1']) {
      expect(repairRomanOption(text)).toBe(text);
    }
  });

  it('is applied by the full option pipeline', () => {
    const out = finalizeOptions([opt('A', 'I, II'), opt('B', '|| ve |||'), opt('C', 'Hepsi')]);
    expect(out[1]?.text).toBe('II ve III');
    expect(out[0]?.text).toBe('I, II');
  });
});

describe('page furniture glued to the last option', () => {
  const base = [opt('A', 'Alpha'), opt('B', 'Bravo'), opt('C', 'Charlie'), opt('D', 'Delta')];

  it('drops a term stamp with a trailing letter', () => {
    const out = cleanOptionNoise([...base, opt('E', 'Echo words 2025-2026 SPRING MID -A')]);
    expect(out[4]?.text).toBe('Echo words');
  });

  it('drops a term stamp ending in a dash', () => {
    expect(cleanOptionNoise([...base, opt('E', 'Echo 2030-2031 FALL FINAL -')])[4]?.text).toBe('Echo');
  });

  it('keeps a real year range when another option has one too', () => {
    const options = [opt('A', 'During 1990-2000'), opt('B', 'During 2001-2010'), opt('C', 'Never'), opt('D', 'Always'), opt('E', 'During 2011-2020')];
    expect(cleanOptionNoise(options)).toEqual(options);
  });
});

describe('premises with garbled Roman numerals', () => {
  it('renumbers I, II, II, V into I..IV and keeps the closing sentence', () => {
    const out = formatStem('I. Alpha item II. Bravo item II. Charlie item V. Delta item Yukarıda verilen ifadelerin sıralaması hangisidir?');
    expect(out).toBe('I. Alpha item\nII. Bravo item\nIII. Charlie item\nIV. Delta item\nYukarıda verilen ifadelerin sıralaması hangisidir?');
  });

  it('handles I, I, II, IV, V (five premises, two wrong)', () => {
    const out = formatStem('I. One item I. Two item II. Three item IV. Four item V. Five item Yukarıdakilerden hangileri doğrudur?');
    expect(out.split('\n')).toEqual(['I. One item', 'II. Two item', 'III. Three item', 'IV. Four item', 'V. Five item', 'Yukarıdakilerden hangileri doğrudur?']);
  });

  it('does not split stems that merely mention a numeral', () => {
    const stems = ['Which of Phase II. results is true?', 'Chapter I. and II. are short. Which is longer?', 'In section IV. the author argues a point.'];
    for (const stem of stems) expect(formatStem(stem)).toBe(stem);
  });
});
