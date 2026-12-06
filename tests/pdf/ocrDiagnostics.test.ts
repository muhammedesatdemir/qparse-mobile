import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { describeKeyPages, describeOcrEngines, describeOcrPages, describeParsed } from '../../src/pdf/ocrDiagnostics';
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

describe('OCR engine diagnostics', () => {
  const page = (pageNumber: number, engine?: string) => ({
    pageNumber, pageWidth: 600, pageHeight: 800, bitmapWidth: 1600, bitmapHeight: 2100, lines: [], ...(engine === undefined ? {} : { engine }),
  });

  it('names the engine and key pass scores of each page', () => {
    const lines = describeOcrEngines([page(1, 'engine=hybrid tess=40/44'), page(2, 'engine=hybrid tess=3/4; key: first=8 tess-sparse=30 -> tess-sparse')]);
    expect(lines[0]).toBe('page 1: engine=hybrid tess=40/44');
    expect(lines[1]).toContain('-> tess-sparse');
  });

  it('marks pages from builds that do not report an engine', () => {
    expect(describeOcrEngines([page(3)])).toEqual(['page 3: engine=unknown']);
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
