import { beforeEach, describe, expect, it } from 'vitest';
import { parseExam } from '../../src/core/parser';
import { planRepair } from '../../src/repair/merge';
import { getAttemptAnswers, recordAnswer, startAttempt } from '../../src/storage/attempts';
import type { DatabaseClient } from '../../src/storage/client';
import { deleteDeck, getDeckWithQuestions, saveParsedExam, updateQuestion } from '../../src/storage/decks';
import { migrate } from '../../src/storage/migrations';
import {
  applyRepair,
  dismissRepairSuggestion,
  getDeckSource,
  getRepairAccess,
  hasRepairBackup,
  revertRepair,
  saveDeckSource,
  setRepairAccess,
} from '../../src/storage/repairs';
import { standardExamPages } from '../parser/builders';
import { createMemoryClient } from '../storage/memoryClient';

let db: DatabaseClient;
let deckId: number;

beforeEach(async () => {
  db = createMemoryClient();
  await migrate(db);
  deckId = await saveParsedExam(db, parseExam(standardExamPages()), 'sample.pdf');
});

const load = async () => (await getDeckWithQuestions(db, deckId))!;

/** Changes question 1's text and answer and adds question 10. */
async function repair() {
  const options = (await load()).questions[0]!.options;
  const plan = planRepair((await load()).questions, {
    questions: [
      { number: 1, text: 'Repaired stem', options },
      { number: 10, text: 'Recovered stem', options },
    ],
    answerKey: [{ number: 1, answer: 'B', cancelled: false }],
  });
  await applyRepair(db, deckId, plan, [1, 2]);
}

describe('applyRepair and revertRepair', () => {
  it('updates rows in place, rescores answers, and restores everything', async () => {
    const before = await load();
    const attemptId = await startAttempt(db, deckId, 'focus');
    await recordAnswer(db, attemptId, before.questions[0]!.id, 'A');

    await repair();
    const repaired = await load();
    expect(repaired.deck.questionCount).toBe(10);
    expect(repaired.questions[0]).toMatchObject({ id: before.questions[0]!.id, text: 'Repaired stem', correctOption: 'B', edited: false });
    expect((await getAttemptAnswers(db, attemptId))[0]?.isCorrect).toBe(false);
    expect(await hasRepairBackup(db, deckId)).toBe(true);

    expect(await revertRepair(db, deckId)).toBe(true);
    expect(await load()).toEqual(before);
    expect((await getAttemptAnswers(db, attemptId))[0]?.isCorrect).toBe(true);
    expect(await hasRepairBackup(db, deckId)).toBe(false);
    expect(await revertRepair(db, deckId)).toBe(false);
  });

  it('also undoes edits made after the repair', async () => {
    const before = await load();
    await repair();
    await updateQuestion(db, before.questions[1]!.id, { text: 'Edited later' });
    await revertRepair(db, deckId);
    expect(await load()).toEqual(before);
  });

  it('marks answers wrong, not broken, when a repair cancels a question', async () => {
    const first = (await load()).questions[0]!;
    const attemptId = await startAttempt(db, deckId, 'focus');
    await recordAnswer(db, attemptId, first.id, 'A');
    await applyRepair(db, deckId, planRepair((await load()).questions, { questions: [], answerKey: [{ number: 1, answer: null, cancelled: true }] }), [1]);
    expect((await getAttemptAnswers(db, attemptId))[0]?.isCorrect).toBe(false);
  });

  it('removes source pages and backup with the deck', async () => {
    await saveDeckSource(db, deckId, { questions: [1, 2], answerKey: [3] });
    expect((await getDeckSource(db, deckId))?.pages).toEqual({ questions: [1, 2], answerKey: [3] });
    await repair();
    await deleteDeck(db, deckId);
    expect(await getDeckSource(db, deckId)).toBeNull();
    expect(await hasRepairBackup(db, deckId)).toBe(false);
  });
});

describe('repair turns', () => {
  const state = async () => (await getDeckSource(db, deckId))!;
  const nothing = { updates: [], additions: [] };

  beforeEach(() => saveDeckSource(db, deckId, { questions: [1, 2, 3], answerKey: [4] }, true));

  it('records the pages and turns of each success, which a revert does not return', async () => {
    expect(await state()).toMatchObject({ repairedQuestionPages: [], repairTurnsUsed: 0, lowConfidence: true });
    await repair();
    expect(await state()).toMatchObject({ repairedQuestionPages: [1, 2], repairTurnsUsed: 1 });
    await revertRepair(db, deckId);
    expect(await state()).toMatchObject({ repairedQuestionPages: [1, 2], repairTurnsUsed: 1 });
  });

  it('reverts only the last turn', async () => {
    await repair();
    const afterFirst = await load();
    const second = planRepair(afterFirst.questions, { questions: [], answerKey: [{ number: 2, answer: null, cancelled: true }] });
    await applyRepair(db, deckId, second, [3]);
    expect(await state()).toMatchObject({ repairedQuestionPages: [1, 2, 3], repairTurnsUsed: 2 });
    await revertRepair(db, deckId);
    expect(await load()).toEqual(afterFirst);
    expect(await hasRepairBackup(db, deckId)).toBe(false);
  });

  it('counts a turn that changed nothing, keeping the earlier way back', async () => {
    await applyRepair(db, deckId, nothing, [1]);
    expect(await hasRepairBackup(db, deckId)).toBe(false);
    await repair();
    await applyRepair(db, deckId, nothing, [3]);
    expect((await state()).repairTurnsUsed).toBe(3);
    expect(await hasRepairBackup(db, deckId)).toBe(true);
  });

  it('remembers a closed suggestion', async () => {
    await dismissRepairSuggestion(db, deckId);
    expect((await state()).suggestionDismissed).toBe(true);
  });

  it.each([
    ['a short booklet', '[1,2]', '[3]', [1, 2]],
    ['a long booklet', '[1,2,3,4,5,6,7]', '[8]', [1, 2, 3, 4, 5]],
    ['a key under the last questions', '[1,2,3,4,5,6,7,8]', '[8]', [1, 2, 3, 4, 5]],
  ])('counts one turn for %s repaired before the upgrade', async (_name, questions, keys, covered) => {
    const old = createMemoryClient();
    await migrate(old, 5);
    const id = await saveParsedExam(old, parseExam(standardExamPages()), 'x');
    await old.runAsync('INSERT INTO deck_sources (deck_id, question_pages, key_pages) VALUES (?, ?, ?)', id, questions, keys);
    await old.runAsync("INSERT INTO repair_backups (deck_id, questions, created_at) VALUES (?, '[]', '2026-01-01')", id);
    await migrate(old);
    expect(await getDeckSource(old, id)).toMatchObject({ repairedQuestionPages: covered, repairTurnsUsed: 1 });
  });
});

describe('repair access storage', () => {
  it('starts unused with no credits and round-trips', async () => {
    expect(await getRepairAccess(db)).toEqual({ freeSmartRepairUsed: false, smartRepairCredits: 0, lastFallbackDay: null });
    const next = { freeSmartRepairUsed: true, smartRepairCredits: 2, lastFallbackDay: '2026-01-02' };
    await setRepairAccess(db, next);
    expect(await getRepairAccess(db)).toEqual(next);
  });
});

describe('dismissRepairSuggestion', () => {
  it('closes the hint of one deck only', async () => {
    const other = await saveParsedExam(db, parseExam(standardExamPages()), 'sample.pdf');
    for (const id of [deckId, other]) await saveDeckSource(db, id, { questions: [1], answerKey: [] }, true);
    await dismissRepairSuggestion(db, deckId);
    expect(await getDeckSource(db, deckId)).toMatchObject({ suggestionDismissed: true });
    expect(await getDeckSource(db, other)).toMatchObject({ suggestionDismissed: false, repairTurnsUsed: 0 });
  });
});
