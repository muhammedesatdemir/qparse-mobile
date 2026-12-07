import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { splitBareOptions } from '../../src/core/parser/options';
import type { OptionLabel, ParsedOption } from '../../src/core/parser';
import { question, sampleQuestion, singleColumnPage } from './builders';

/** All text is made-up placeholder content. */

const parse = (...parts: string[][]) => parseExam([singleColumnPage(1, parts.flat())]);
const optionTexts = (q: { options: ParsedOption[] } | undefined) => q?.options.map((o) => o.text);

describe('questions whose number was not read', () => {
  const lost = (...stem: string[]) => [...stem, 'A) Red', 'B) Green', 'C) Blue', 'D) Gray', 'E) Pink'];

  it('splits a numberless question out of the previous last option', () => {
    const exam = parse(sampleQuestion(1), lost('Which sample colour is', 'the second one?'), sampleQuestion(3));
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3]);
    expect(exam.questions[0]?.options[4]?.text).toBe('Echo 1');
    expect(exam.questions[1]?.text).toBe('Which sample colour is the second one?');
    expect(optionTexts(exam.questions[1])).toEqual(['Red', 'Green', 'Blue', 'Gray', 'Pink']);
    expect(exam.warnings.join(' ')).toContain('Question 2 was recovered');
  });

  it('works when the A marker was lost as well', () => {
    const exam = parse(sampleQuestion(1), ['Which sample colour?', 'Red', 'B) Green', 'C) Blue'], sampleQuestion(3));
    expect(exam.questions.map((q) => q.number)).toEqual([1, 2, 3]);
    expect(optionTexts(exam.questions[1])).toEqual(['Red', 'Green', 'Blue']);
  });

  it('keeps wrapped option text with the previous question', () => {
    const exam = parse(sampleQuestion(1), ['continues on a second line'], lost('Which colour?'));
    expect(exam.questions[0]?.options[4]?.text).toBe('Echo 1 continues on a second line');
    expect(exam.questions[1]?.text).toBe('Which colour?');
  });

  it('does not split without a question mark', () => {
    const exam = parse(sampleQuestion(1), ['Some stray note', 'A) Red', 'B) Green']);
    expect(exam.questions).toHaveLength(1);
  });
});

describe('side-by-side options with lost parentheses', () => {
  const only = (text: string): ParsedOption[] => [{ label: 'A', text }];
  const read = (text: string) => splitBareOptions(only(text)).map((o) => `${o.label}:${o.text}`);

  it('separates them and recovers one missing letter', () => {
    expect(read('11 B 22 33 D 44 E) 55')).toEqual(['A:11', 'B:22', 'C:33', 'D:44', 'E:55']);
    expect(read('Red B Green C Blue D Gray')).toEqual(['A:Red', 'B:Green', 'C:Blue', 'D:Gray']);
  });

  it.each([
    'Vitamin B ve C',
    'Types A, B, C, D and E',
    'Plan B',
    'Group B or D',
    'Red B Green C Blue',
    'Bravo 2 D) Delta E) Echo',
    'first B second third fourth D fifth E) sixth',
  ])('leaves ordinary text alone: %s', (text) => {
    expect(read(text)).toEqual([`A:${text}`]);
  });

  it('leaves a complete option list alone', () => {
    const full = (['A', 'B', 'C', 'D', 'E'] as OptionLabel[]).map((label) => ({ label, text: 'x B y C z' }));
    expect(splitBareOptions(full)).toBe(full);
  });

  it('works through the whole parser', () => {
    const exam = parse(question(1, 'Which number?', ['11 B 22 33 D 44 E) 55']));
    expect(optionTexts(exam.questions[0])).toEqual(['11', '22', '33', '44', '55']);
  });
});
