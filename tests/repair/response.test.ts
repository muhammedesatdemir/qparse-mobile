import { describe, expect, it } from 'vitest';
import { parseRepairResult } from '../../src/repair/response';

const options = [
  { label: 'A', text: 'One' },
  { label: 'B', text: 'Two' },
];

describe('parseRepairResult', () => {
  it('keeps usable entries and drops broken ones one by one', () => {
    const result = parseRepairResult({
      questions: [
        { number: 1, text: ' Stem? ', options },
        { number: 2, text: '', options },
        { number: 3, text: 'Stem?', options: [options[0]] },
        { number: 4, text: 'Stem?', options: [options[1], options[0]] },
        { number: 5, text: 'Stem?', options: [options[0], { label: 'B', text: ' ' }] },
        { number: 1, text: 'Second copy', options },
        null,
      ],
      answerKey: [
        { number: 1, answer: 'B', cancelled: false },
        { number: 2, answer: null, cancelled: false },
        { number: 3, answer: null, cancelled: true },
        { number: 0, answer: 'A', cancelled: false },
        { number: 4, answer: 'Z', cancelled: false },
      ],
    });
    expect(result?.questions).toEqual([{ number: 1, text: 'Stem?', options }]);
    expect(result?.answerKey).toEqual([
      { number: 1, answer: 'B', cancelled: false },
      { number: 3, answer: null, cancelled: true },
    ]);
  });

  it('rejects bodies with nothing usable', () => {
    expect(parseRepairResult(null)).toBeNull();
    expect(parseRepairResult({ error: 'x' })).toBeNull();
    expect(parseRepairResult({ questions: [], answerKey: [] })).toBeNull();
  });
});
