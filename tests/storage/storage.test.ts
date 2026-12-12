import { beforeEach, describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
// Import modules directly: the barrel pulls in `expo-sqlite`, which needs React Native.
import {
  finishAttempt,
  getAttempt,
  getAttemptAnswers,
  getAttemptSummary,
  listAttemptSummaries,
  listAttempts,
  recordAnswer,
  startAttempt,
} from '../../src/storage/attempts';
import type { DatabaseClient } from '../../src/storage/client';
import {
  deleteDeck,
  getDeckWithQuestions,
  listDecks,
  saveParsedExam,
  updateDeck,
  updateQuestion,
} from '../../src/storage/decks';
import { SCHEMA_VERSION, migrate } from '../../src/storage/migrations';
import { getDeckSource, saveDeckSource } from '../../src/storage/repairs';
import { standardExamPages } from '../parser/builders';
import { createMemoryClient } from './memoryClient';

let db: DatabaseClient;

beforeEach(async () => {
  db = createMemoryClient();
  await migrate(db);
});

/** Saves the synthetic 9-question exam (Q4 cancelled). */
async function saveStandardDeck(): Promise<number> {
  return saveParsedExam(db, parseExam(standardExamPages()), 'sample.pdf');
}

describe('migrate', () => {
  it('is idempotent and sets user_version', async () => {
    await saveStandardDeck();
    await migrate(db);
    await migrate(db);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(SCHEMA_VERSION);
    expect(await listDecks(db)).toHaveLength(1); // data survives repeated migrations
  });
});

describe('decks', () => {
  it('saves a parsed exam and reads it back', async () => {
    const deckId = await saveStandardDeck();
    const result = await getDeckWithQuestions(db, deckId);

    expect(result?.deck).toMatchObject({ title: 'Sample Practice Exam', sourceName: 'sample.pdf', questionCount: 9 });
    expect(result?.questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(result?.questions[0]).toMatchObject({ text: 'Sample stem for question 1?', correctOption: 'A', edited: false });
    expect(result?.questions[0]?.options).toHaveLength(5);
    expect(result?.questions[3]).toMatchObject({ isCancelled: true, correctOption: null });
    expect(result?.questions[8]?.correctOption).toBe('C'); // footnote override survived
    expect((await listDecks(db)).map((d) => d.id)).toEqual([deckId]);
  });

  it('falls back to the source name when the exam has no title', async () => {
    const exam = parseExam(standardExamPages());
    await saveParsedExam(db, { ...exam, title: null }, 'untitled.pdf');
    expect((await listDecks(db))[0]?.title).toBe('untitled.pdf');
  });

  it('rejects an exam without questions and leaves nothing behind', async () => {
    const exam = parseExam([]);
    await expect(saveParsedExam(db, exam, 'empty.pdf')).rejects.toThrow(/without questions/);
    expect(await listDecks(db)).toEqual([]);
  });

  it('returns null for an unknown deck', async () => {
    expect(await getDeckWithQuestions(db, 999)).toBeNull();
  });
});

describe('attempts', () => {
  it('records answers with instant verdicts and summarizes them', async () => {
    const deckId = await saveStandardDeck();
    const { questions } = (await getDeckWithQuestions(db, deckId))!;
    const attemptId = await startAttempt(db, deckId, 'focus');

    expect(await recordAnswer(db, attemptId, questions[0]!.id, 'A')).toBe(true);
    expect(await recordAnswer(db, attemptId, questions[1]!.id, 'E')).toBe(false);
    await finishAttempt(db, attemptId);

    // 9 questions minus the cancelled one.
    expect(await getAttemptSummary(db, attemptId)).toEqual({
      attemptId,
      total: 8,
      answered: 2,
      correct: 1,
      incorrect: 1,
    });
    expect((await listAttempts(db, deckId))[0]?.finishedAt).not.toBeNull();
  });

  it('replaces an answer for the same question instead of duplicating it', async () => {
    const deckId = await saveStandardDeck();
    const { questions } = (await getDeckWithQuestions(db, deckId))!;
    const attemptId = await startAttempt(db, deckId, 'list');

    await recordAnswer(db, attemptId, questions[0]!.id, 'B');
    await recordAnswer(db, attemptId, questions[0]!.id, 'A');
    expect(await getAttemptSummary(db, attemptId)).toMatchObject({ answered: 1, correct: 1 });
  });

  it('resets by starting a new attempt and keeps earlier ones intact', async () => {
    const deckId = await saveStandardDeck();
    const { questions } = (await getDeckWithQuestions(db, deckId))!;

    const first = await startAttempt(db, deckId, 'focus');
    await recordAnswer(db, first, questions[0]!.id, 'A');
    await finishAttempt(db, first);

    const second = await startAttempt(db, deckId, 'list');
    expect(await getAttemptSummary(db, second)).toMatchObject({ answered: 0, correct: 0 });
    expect(await getAttemptSummary(db, first)).toMatchObject({ answered: 1, correct: 1 });
    expect((await listAttempts(db, deckId)).map((a) => a.id)).toEqual([second, first]);
  });

  it('rejects an answer for a question from another deck', async () => {
    const deckA = await saveStandardDeck();
    const deckB = await saveStandardDeck();
    const questionInB = (await getDeckWithQuestions(db, deckB))!.questions[0]!;
    const attemptInA = await startAttempt(db, deckA, 'focus');
    await expect(recordAnswer(db, attemptInA, questionInB.id, 'A')).rejects.toThrow(/does not belong/);
  });
});

describe('updateQuestion', () => {
  it('corrects text, options and the correct answer, and marks the question edited', async () => {
    const deckId = await saveStandardDeck();
    const target = (await getDeckWithQuestions(db, deckId))!.questions[0]!;

    await updateQuestion(db, target.id, { text: 'Fixed stem?', correctOption: 'C' });
    await updateQuestion(db, target.id, { options: target.options.map((o) => ({ ...o, text: `${o.text}!` })) });

    const fixed = (await getDeckWithQuestions(db, deckId))!.questions[0]!;
    expect(fixed).toMatchObject({ text: 'Fixed stem?', correctOption: 'C', edited: true });
    expect(fixed.options[0]?.text).toBe('Alpha 1!');
  });

  it('can clear the correct answer and rejects an answer outside the options', async () => {
    const deckId = await saveStandardDeck();
    const target = (await getDeckWithQuestions(db, deckId))!.questions[0]!;

    await updateQuestion(db, target.id, { correctOption: null });
    expect((await getDeckWithQuestions(db, deckId))!.questions[0]?.correctOption).toBeNull();

    await updateQuestion(db, target.id, { options: target.options.slice(0, 2) });
    await expect(updateQuestion(db, target.id, { correctOption: 'D' })).rejects.toThrow(/not among/);
    await expect(updateQuestion(db, 9999, { text: 'x' })).rejects.toThrow(/not found/);
  });

  it('re-scores recorded answers when the correct option changes', async () => {
    const deckId = await saveStandardDeck();
    const target = (await getDeckWithQuestions(db, deckId))!.questions[0]!;

    const attemptId = await startAttempt(db, deckId, 'focus');
    await recordAnswer(db, attemptId, target.id, 'A');
    expect((await getAttemptSummary(db, attemptId)).correct).toBe(1);

    await updateQuestion(db, target.id, { correctOption: 'B' });
    expect((await getAttemptSummary(db, attemptId)).correct).toBe(0);
    expect((await getAttemptAnswers(db, attemptId))[0]).toMatchObject({ selectedOption: 'A', isCorrect: false });
  });

  it('removes a cancelled question from the score', async () => {
    const deckId = await saveStandardDeck();
    const [first] = (await getDeckWithQuestions(db, deckId))!.questions;
    const attemptId = await startAttempt(db, deckId, 'list', 'exam');
    await recordAnswer(db, attemptId, first!.id, 'A');
    expect(await getAttemptSummary(db, attemptId)).toMatchObject({ total: 8, answered: 1, correct: 1 });

    await updateQuestion(db, first!.id, { isCancelled: true });
    expect(await getAttemptSummary(db, attemptId)).toMatchObject({ total: 7, answered: 0, correct: 0 });
  });
});

describe('deleteDeck', () => {
  it('cascades to questions, attempts and answers without touching other decks', async () => {
    const doomed = await saveStandardDeck();
    const kept = await saveStandardDeck();
    const { questions } = (await getDeckWithQuestions(db, doomed))!;
    const attemptId = await startAttempt(db, doomed, 'focus');
    await recordAnswer(db, attemptId, questions[0]!.id, 'A');
    const keptAttempt = await startAttempt(db, kept, 'focus');

    await deleteDeck(db, doomed);

    const count = async (table: string) =>
      (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;
    expect(await getDeckWithQuestions(db, doomed)).toBeNull();
    expect(await count('questions')).toBe(9); // only the kept deck's questions remain
    expect(await count('attempts')).toBe(1);
    expect(await count('attempt_answers')).toBe(0);
    expect((await listAttempts(db, kept)).map((a) => a.id)).toEqual([keptAttempt]);
  });
});

describe('deck name and course', () => {
  const deckOf = async (deckId: number) => (await getDeckWithQuestions(db, deckId))!.deck;

  it('upgrades a v7 database in place and leaves old decks without a course', async () => {
    const old = createMemoryClient();
    await migrate(old, 7);
    await old.runAsync("INSERT INTO decks (title, source_name, question_count, created_at) VALUES ('Old', 'old.pdf', 1, 'then')");
    await old.runAsync("INSERT INTO questions (deck_id, number, text, options, correct_option) VALUES (1, 1, 'Old stem?', '[]', 'A')");
    await old.runAsync("INSERT INTO attempts (deck_id, mode, started_at) VALUES (1, 'focus', 'then')");
    await saveDeckSource(old, 1, { questions: [1, 2], answerKey: [3] });
    await migrate(old);

    expect((await listDecks(old))[0]).toEqual({ id: 1, title: 'Old', category: null, sourceName: 'old.pdf', questionCount: 1, createdAt: 'then' });
    expect((await getDeckWithQuestions(old, 1))!.questions).toHaveLength(1);
    expect(await listAttempts(old, 1)).toHaveLength(1);
    expect((await getDeckSource(old, 1))?.pages).toEqual({ questions: [1, 2], answerKey: [3] });
  });

  it('renames a deck without touching its source, questions, attempts or source pages', async () => {
    const deckId = await saveStandardDeck();
    await saveDeckSource(db, deckId, { questions: [1], answerKey: [2] });
    const attemptId = await startAttempt(db, deckId, 'focus');
    const before = (await getDeckWithQuestions(db, deckId))!;

    await updateDeck(db, deckId, { title: '  Week 1 \n Review ', category: 'Sample Course' });

    const after = (await getDeckWithQuestions(db, deckId))!;
    expect(after.deck).toEqual({ ...before.deck, title: 'Week 1 Review', category: 'Sample Course' });
    expect(after.questions).toEqual(before.questions);
    expect((await listAttempts(db, deckId)).map((a) => a.id)).toEqual([attemptId]);
    expect((await getDeckSource(db, deckId))?.pages).toEqual({ questions: [1], answerKey: [2] });
  });

  it('removes a course', async () => {
    const deckId = await saveStandardDeck();
    await updateDeck(db, deckId, { title: 'Deck', category: 'Tarih' });
    await updateDeck(db, deckId, { title: 'Deck', category: '  ' });
    expect((await deckOf(deckId)).category).toBeNull();
  });

  it('keeps the spelling another deck uses, and lets the only deck of a course respell it', async () => {
    const first = await saveStandardDeck();
    const second = await saveStandardDeck();
    await updateDeck(db, first, { title: 'One', category: 'ingilizce' });

    await updateDeck(db, first, { title: 'One', category: 'İngilizce' });
    expect((await deckOf(first)).category).toBe('İngilizce');

    await updateDeck(db, second, { title: 'Two', category: 'INGILIZCE' });
    expect((await deckOf(second)).category).toBe('İngilizce');
  });

  it('rejects an empty name and an unknown deck', async () => {
    const deckId = await saveStandardDeck();
    await expect(updateDeck(db, deckId, { title: '   ', category: null })).rejects.toThrow(/name/);
    expect((await deckOf(deckId)).title).toBe('Sample Practice Exam');
    await expect(updateDeck(db, 999, { title: 'Ghost', category: null })).rejects.toThrow(/not found/);
  });
});

describe('v1 -> v2 migration and explanations', () => {
  it('upgrades an existing v1 database in place and keeps its rows', async () => {
    const old = createMemoryClient();
    await migrate(old, 1);
    await old.runAsync("INSERT INTO decks (title, source_name, question_count, created_at) VALUES ('Old', 'old.pdf', 1, 'then')");
    await old.runAsync(
      "INSERT INTO questions (deck_id, number, text, options, correct_option) VALUES (1, 1, 'Old stem?', '[]', 'A')",
    );
    expect((await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(1);

    await migrate(old);
    await migrate(old); // idempotent

    expect((await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(8);
    const stored = (await getDeckWithQuestions(old, 1))!.questions[0];
    expect(stored).toMatchObject({ text: 'Old stem?', correctOption: 'A', explanation: null });
  });

  it('saves, reads and edits the explanation of a question', async () => {
    const exam = parseExam(standardExamPages());
    const withSolution = {
      ...exam,
      questions: exam.questions.map((q) => (q.number === 1 ? { ...q, explanation: 'Step one.\nStep two.' } : q)),
    };
    const deckId = await saveParsedExam(db, withSolution, 'sample.pdf');
    const [first, second] = (await getDeckWithQuestions(db, deckId))!.questions;
    expect(first?.explanation).toBe('Step one.\nStep two.');
    expect(second?.explanation).toBeNull();

    await updateQuestion(db, first!.id, { explanation: 'Edited.' });
    expect((await getDeckWithQuestions(db, deckId))!.questions[0]).toMatchObject({ explanation: 'Edited.', edited: true });
    await updateQuestion(db, first!.id, { explanation: null });
    expect((await getDeckWithQuestions(db, deckId))!.questions[0]?.explanation).toBeNull();
  });
});

describe('attempt styles and score lists', () => {
  it('stores the attempt style and lists scored attempts newest first', async () => {
    const deckId = await saveStandardDeck();
    const { questions } = (await getDeckWithQuestions(db, deckId))!;

    const practice = await startAttempt(db, deckId, 'focus');
    await recordAnswer(db, practice, questions[0]!.id, 'A');
    await finishAttempt(db, practice);
    const exam = await startAttempt(db, deckId, 'list', 'exam');

    expect(await getAttempt(db, exam)).toMatchObject({ style: 'exam', mode: 'list', finishedAt: null });
    expect(await getAttempt(db, practice)).toMatchObject({ style: 'practice' });
    expect(await getAttempt(db, 999)).toBeNull();

    const scored = await listAttemptSummaries(db, deckId);
    expect(scored.map((a) => a.id)).toEqual([exam, practice]);
    expect(scored[1]).toMatchObject({ total: 8, answered: 1, correct: 1, incorrect: 0 });
    expect(scored[0]).toMatchObject({ answered: 0, correct: 0 });
    expect(await getAttemptAnswers(db, practice)).toEqual([
      { questionId: questions[0]!.id, selectedOption: 'A', isCorrect: true },
    ]);
  });

  it('upgrades a v2 database to v3 with the default style', async () => {
    const old = createMemoryClient();
    await migrate(old, 2);
    await old.runAsync("INSERT INTO decks (title, source_name, question_count, created_at) VALUES ('Old', 'old.pdf', 1, 'then')");
    await old.runAsync("INSERT INTO attempts (deck_id, mode, started_at) VALUES (1, 'focus', 'then')");
    await migrate(old);
    expect(await getAttempt(old, 1)).toMatchObject({ style: 'practice' });
  });
});

describe('clearing the correct option of an answered question', () => {
  it('stores it and counts the recorded answer as not correct', async () => {
    const deckId = await saveStandardDeck();
    const first = (await getDeckWithQuestions(db, deckId))!.questions[0]!;
    const attemptId = await startAttempt(db, deckId, 'focus');
    expect(await recordAnswer(db, attemptId, first.id, 'A')).toBe(true);

    await updateQuestion(db, first.id, { correctOption: null });

    expect((await getDeckWithQuestions(db, deckId))!.questions[0]?.correctOption).toBeNull();
    expect((await getAttemptAnswers(db, attemptId))[0]).toMatchObject({ selectedOption: 'A', isCorrect: false });
  });
});
