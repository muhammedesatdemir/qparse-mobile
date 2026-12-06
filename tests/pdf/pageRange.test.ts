import { describe, expect, it } from 'vitest';
import { chunkSpans, defaultSpan, parseSpan, shouldAskForRange } from '../../src/pdf/pageRange';

describe('page range helpers', () => {
  it('defaults to the whole PDF up to 6 pages and to 1-4 beyond', () => {
    expect(defaultSpan(1)).toEqual({ start: 1, end: 1 });
    expect(defaultSpan(6)).toEqual({ start: 1, end: 6 });
    expect(defaultSpan(7)).toEqual({ start: 1, end: 4 });
    expect(defaultSpan(16)).toEqual({ start: 1, end: 4 });
  });

  it('offers chunk chips only for larger PDFs', () => {
    expect(chunkSpans(6)).toEqual([]);
    expect(chunkSpans(10)).toEqual([{ start: 1, end: 4 }, { start: 5, end: 8 }, { start: 9, end: 10 }]);
    expect(chunkSpans(16).map((s) => `${s.start}-${s.end}`)).toEqual(['1-4', '5-8', '9-12', '13-16']);
    expect(chunkSpans(500)).toHaveLength(6);
  });

  it('asks for a range only above 6 pages', () => {
    expect([1, 6].map(shouldAskForRange)).toEqual([false, false]);
    expect([7, 16].map(shouldAskForRange)).toEqual([true, true]);
  });

  it('accepts only whole-number spans inside the PDF', () => {
    expect(parseSpan('2', '5', 16)).toEqual({ start: 2, end: 5 });
    expect(parseSpan('5', '5', 5)).toEqual({ start: 5, end: 5 });
    expect(parseSpan('0', '3', 16)).toBeNull();
    expect(parseSpan('4', '3', 16)).toBeNull();
    expect(parseSpan('1', '17', 16)).toBeNull();
    expect(parseSpan('', '3', 16)).toBeNull();
    expect(parseSpan('1.5', '3', 16)).toBeNull();
  });
});
