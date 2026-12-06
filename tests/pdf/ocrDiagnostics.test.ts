import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { describeKeyPages, describeOcrPages, describeParsed } from '../../src/pdf/ocrDiagnostics';
import { standardExamPages } from '../parser/builders';

describe('OCR diagnostics', () => {
  it('summarises every page in one line', () => {
    const lines = describeOcrPages(standardExamPages());
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^page 1: ocrItems=\d+, kept=\d+, columns=double, lines=\d+$/);
  });

  it('summarises the parse result', () => {
    expect(describeParsed(parseExam(standardExamPages()))).toBe('parsed: questions=9, answers=8');
  });
});

describe('answer key diagnostics', () => {
  it('dumps the key page rows and lists unanswered questions', () => {
    const pages = standardExamPages();
    const dumps = describeKeyPages(pages);
    expect(dumps).toHaveLength(1);
    expect(dumps[0]).toMatch(/^key page 3: /);
    expect(dumps[0]).toContain('CEVAP ANAHTARI');

    const noKey = parseExam(pages.slice(0, 2));
    expect(describeParsed(noKey)).toBe('parsed: questions=9, answers=0, missing=1,2,3,4,5,6,7,8,9');
  });
});
