import { describe, expect, it } from 'vitest';
import type { ParsedOption } from '../../src/core/parser/types';
import { planRepair } from '../../src/repair/merge';
import type { StoredQuestion } from '../../src/storage/decks';

const options = (count: number, suffix = ''): ParsedOption[] =>
  (['A', 'B', 'C', 'D', 'E'] as const).slice(0, count).map((label) => ({ label, text: `Option ${label}${suffix}` }));

const stored = (number: number, over: Partial<StoredQuestion> = {}): StoredQuestion => ({
  id: number * 10,
  deckId: 1,
  number,
  text: `Stem ${number}`,
  options: options(5),
  correctOption: 'A',
  explanation: null,
  isCancelled: false,
  edited: false,
  ...over,
});

const read = (number: number, text = `Stem ${number}`, count = 5) => ({ number, text, options: options(count) });
const key = (number: number, answer: 'A' | 'B' | 'E' | null, cancelled = false) => ({ number, answer, cancelled });

describe('planRepair', () => {
  it('updates changed text, keeps the answer when the key says nothing, and skips unchanged questions', () => {
    const plan = planRepair([stored(1), stored(2)], { questions: [read(1, 'Fixed stem'), read(2)], answerKey: [] });
    expect(plan.updates).toEqual([{ id: 10, text: 'Fixed stem', options: options(5), correctOption: 'A', isCancelled: false }]);
    expect(plan.additions).toEqual([]);
  });

  it('never touches a question the user edited', () => {
    const plan = planRepair([stored(1, { edited: true })], { questions: [read(1, 'Other')], answerKey: [key(1, 'B')] });
    expect(plan.updates).toEqual([]);
    expect(plan.additions).toEqual([]);
  });

  it('ignores the content of a re-read with fewer options but still applies the key', () => {
    const plan = planRepair([stored(1)], { questions: [read(1, 'Cut off', 3)], answerKey: [key(1, 'E')] });
    expect(plan.updates).toEqual([{ id: 10, text: 'Stem 1', options: options(5), correctOption: 'E', isCancelled: false }]);
  });

  it('applies the key to questions outside the re-read pages, including cancellations', () => {
    const plan = planRepair([stored(1), stored(2, { correctOption: null })], {
      questions: [],
      answerKey: [key(1, null, true), key(2, 'B')],
    });
    expect(plan.updates.map((u) => [u.id, u.correctOption, u.isCancelled])).toEqual([
      [10, null, true],
      [20, 'B', false],
    ]);
  });

  it('keeps the old answer when the key names a missing option', () => {
    const existing = stored(1, { options: options(4) });
    expect(planRepair([existing], { questions: [], answerKey: [key(1, 'E')] }).updates).toEqual([]);
  });

  it('adds questions the device reader lost, with their key answer', () => {
    const plan = planRepair([stored(1)], { questions: [read(2, 'Recovered', 4)], answerKey: [key(2, 'B')] });
    expect(plan.additions).toEqual([{ number: 2, text: 'Recovered', options: options(4), correctOption: 'B', isCancelled: false }]);
  });
});
