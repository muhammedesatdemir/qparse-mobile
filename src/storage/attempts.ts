import type { OptionLabel } from '../core/parser/types';
import type { DatabaseClient } from './client';

export type AttemptMode = 'focus' | 'list';

export interface Attempt {
  id: number;
  deckId: number;
  mode: AttemptMode;
  startedAt: string;
  finishedAt: string | null;
}

export interface AttemptSummary {
  attemptId: number;
  /** Questions in the deck that can be answered (cancelled ones excluded). */
  total: number;
  answered: number;
  correct: number;
  incorrect: number;
}

interface AttemptRow {
  id: number;
  deck_id: number;
  mode: AttemptMode;
  started_at: string;
  finished_at: string | null;
}

const toAttempt = (row: AttemptRow): Attempt => ({
  id: row.id,
  deckId: row.deck_id,
  mode: row.mode,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
});

/** Starts a fresh attempt. Resetting a deck is just starting another one; old attempts stay. */
export async function startAttempt(db: DatabaseClient, deckId: number, mode: AttemptMode): Promise<number> {
  const result = await db.runAsync(
    'INSERT INTO attempts (deck_id, mode, started_at) VALUES (?, ?, ?)',
    deckId,
    mode,
    new Date().toISOString(),
  );
  return result.lastInsertRowId;
}

/** Records (or replaces) the answer for a question and returns whether it was correct. */
export async function recordAnswer(
  db: DatabaseClient,
  attemptId: number,
  questionId: number,
  selectedOption: OptionLabel,
): Promise<boolean> {
  const question = await db.getFirstAsync<{ correct_option: OptionLabel | null }>(
    `SELECT q.correct_option FROM questions q
     JOIN attempts a ON a.deck_id = q.deck_id
     WHERE a.id = ? AND q.id = ?`,
    attemptId,
    questionId,
  );
  if (!question) throw new Error(`Question ${questionId} does not belong to attempt ${attemptId}.`);

  const isCorrect = question.correct_option === selectedOption;
  await db.runAsync(
    `INSERT INTO attempt_answers (attempt_id, question_id, selected_option, is_correct, answered_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (attempt_id, question_id) DO UPDATE SET
       selected_option = excluded.selected_option,
       is_correct = excluded.is_correct,
       answered_at = excluded.answered_at`,
    attemptId,
    questionId,
    selectedOption,
    isCorrect ? 1 : 0,
    new Date().toISOString(),
  );
  return isCorrect;
}

export async function finishAttempt(db: DatabaseClient, attemptId: number): Promise<void> {
  await db.runAsync(
    'UPDATE attempts SET finished_at = ? WHERE id = ? AND finished_at IS NULL',
    new Date().toISOString(),
    attemptId,
  );
}

export async function getAttemptSummary(db: DatabaseClient, attemptId: number): Promise<AttemptSummary> {
  const row = await db.getFirstAsync<{ total: number; answered: number; correct: number }>(
    `SELECT
       (SELECT COUNT(*) FROM questions q WHERE q.deck_id = a.deck_id AND q.is_cancelled = 0) AS total,
       (SELECT COUNT(*) FROM attempt_answers aa WHERE aa.attempt_id = a.id) AS answered,
       (SELECT COALESCE(SUM(aa.is_correct), 0) FROM attempt_answers aa WHERE aa.attempt_id = a.id) AS correct
     FROM attempts a WHERE a.id = ?`,
    attemptId,
  );
  if (!row) throw new Error(`Attempt ${attemptId} not found.`);
  return { attemptId, ...row, incorrect: row.answered - row.correct };
}

/** Attempts of a deck, newest first. */
export async function listAttempts(db: DatabaseClient, deckId: number): Promise<Attempt[]> {
  const rows = await db.getAllAsync<AttemptRow>(
    'SELECT * FROM attempts WHERE deck_id = ? ORDER BY started_at DESC, id DESC',
    deckId,
  );
  return rows.map(toAttempt);
}
