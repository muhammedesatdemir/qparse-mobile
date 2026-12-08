import { describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { hasReadingDamage } from '../../src/core/parser/confidence';
import { describeDeckRepair } from '../../src/repair/status';
import type { DeckSource, RepairAccessState } from '../../src/storage/repairs';
import { keyPage, question, sampleQuestion, standardExamPages, twoColumnPage } from '../parser/builders';

const access: RepairAccessState = { freeSmartRepairUsed: true, smartRepairCredits: 0, lastFallbackDay: null };
const source: DeckSource = { pages: { questions: [1], answerKey: [2] }, lowConfidence: true, suggestionDismissed: false, repaired: false };
const describeWith = (over: Partial<DeckSource> | null, available = true) =>
  describeDeckRepair({ source: over && { ...source, ...over }, available, access, canRevert: false });

describe('describeDeckRepair', () => {
  it('offers a repair and suggests it for a damaged read', () => {
    expect(describeWith({})).toMatchObject({ offer: 'ad', suggest: true, repaired: false });
  });

  it('never offers or suggests a second repair', () => {
    expect(describeWith({ repaired: true })).toMatchObject({ offer: null, scope: null, suggest: false, repaired: true });
  });

  it('does not suggest for a clean read or after the hint was closed, but still offers', () => {
    expect(describeWith({ lowConfidence: false })).toMatchObject({ offer: 'ad', suggest: false });
    expect(describeWith({ suggestionDismissed: true })).toMatchObject({ offer: 'ad', suggest: false });
  });

  it('offers nothing without a stored PDF', () => {
    expect(describeWith(null).offer).toBeNull();
    expect(describeWith({}, false).offer).toBeNull();
  });
});

describe('hasReadingDamage', () => {
  it('is quiet about a clean exam, cancelled question included', () => {
    expect(hasReadingDamage(parseExam(standardExamPages()))).toBe(false);
  });

  it('notices a question that lost options', () => {
    const pages = [
      twoColumnPage(1, [...sampleQuestion(1), ...sampleQuestion(2)], question(3, 'Sample stem?', ['One', 'Two', 'Three'])),
      keyPage(2, 'ABC'),
    ];
    expect(hasReadingDamage(parseExam(pages))).toBe(true);
  });

  it('notices a hole in a readable key, but not a missing key', () => {
    const body = twoColumnPage(1, [...sampleQuestion(1), ...sampleQuestion(2)], sampleQuestion(3));
    expect(hasReadingDamage(parseExam([body, keyPage(2, 'AB-')]))).toBe(true);
    expect(hasReadingDamage(parseExam([body]))).toBe(false);
  });
});
