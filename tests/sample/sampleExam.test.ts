import { beforeEach, describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/i18n';
import { sampleExam } from '../../src/sample/sampleExam';
import { findOrStartAttempt, finishAttempt, getAttempt } from '../../src/storage/attempts';
import type { DatabaseClient } from '../../src/storage/client';
import { getDeckWithQuestions, saveParsedExam } from '../../src/storage/decks';
import { SCHEMA_VERSION, migrate } from '../../src/storage/migrations';
import { getSetting, setSetting } from '../../src/storage/settings';
import { createMemoryClient } from '../storage/memoryClient';

let db: DatabaseClient;

beforeEach(async () => {
  db = createMemoryClient();
  await migrate(db);
});

describe('sampleExam', () => {
  it.each(LOCALES)('has 5 well-formed questions in %s, 2 of them with a solution', (locale) => {
    const exam = sampleExam(locale);
    expect(exam.questions).toHaveLength(5);
    expect(exam.questions.filter((q) => q.explanation !== null)).toHaveLength(2);
    for (const q of exam.questions) {
      expect(q.options.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D', 'E']);
      expect(q.options.some((o) => o.label === q.correctOption)).toBe(true);
      expect(q.isCancelled).toBe(false);
    }
  });

  it('saves as a deck and opens straight into a Practice/Focus attempt', async () => {
    const deckId = await saveParsedExam(db, sampleExam('en'), 'Sample test');
    expect((await getDeckWithQuestions(db, deckId))?.questions).toHaveLength(5);
    const attempt = await getAttempt(db, await findOrStartAttempt(db, deckId));
    expect(attempt).toMatchObject({ deckId, mode: 'focus', style: 'practice', finishedAt: null });
  });
});

describe('findOrStartAttempt', () => {
  it('continues an unfinished attempt and starts a new one once it is finished', async () => {
    const deckId = await saveParsedExam(db, sampleExam('tr'), 'x');
    const first = await findOrStartAttempt(db, deckId);
    expect(await findOrStartAttempt(db, deckId)).toBe(first);
    await finishAttempt(db, first);
    expect(await findOrStartAttempt(db, deckId)).not.toBe(first);
  });

  it('only continues an attempt of the requested style when one is given', async () => {
    const deckId = await saveParsedExam(db, sampleExam('en'), 'x');
    const practice = await findOrStartAttempt(db, deckId);
    const exam = await findOrStartAttempt(db, deckId, 'exam');
    expect(exam).not.toBe(practice);
    expect((await getAttempt(db, exam))?.style).toBe('exam');
    expect(await findOrStartAttempt(db, deckId, 'exam')).toBe(exam);
  });
});

describe('v3 -> v4 migration and settings', () => {
  it('adds app_settings to a v3 database without touching existing rows', async () => {
    const old = createMemoryClient();
    await migrate(old, 3);
    const deckId = await saveParsedExam(old, sampleExam('en'), 'x');
    await migrate(old);
    expect((await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
    expect((await getDeckWithQuestions(old, deckId))?.questions).toHaveLength(5);
    expect(await getSetting(old, 'locale')).toBeNull();
  });

  it('stores, overwrites and reads settings', async () => {
    expect(await getSetting(db, 'welcome_seen')).toBeNull();
    await setSetting(db, 'welcome_seen', '1');
    await setSetting(db, 'locale', 'tr');
    await setSetting(db, 'locale', 'en');
    expect(await getSetting(db, 'welcome_seen')).toBe('1');
    expect(await getSetting(db, 'locale')).toBe('en');
  });
});
