import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { describeOcrPages, describeParsed } from '../../src/pdf/ocrDiagnostics';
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
