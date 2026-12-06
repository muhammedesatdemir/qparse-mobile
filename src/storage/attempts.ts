import type { OptionLabel } from '../core/parser/types';
import type { DatabaseClient } from './client';

/** Initial view of an attempt. */
export type AttemptMode = 'focus' | 'list';
/** `practice` gives instant feedback; `exam` hides results until the attempt is finished. */
export type AttemptStyle = 'practice' | 'exam';

export interface Attempt {
  id: number;
  deckId: number;
  mode: AttemptMode;
  style: AttemptStyle;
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

export type AttemptWithScore = Attempt & Omit<AttemptSummary, 'attemptId'>;

export interface AttemptAnswer {
  questionId: number;
  selectedOption: OptionLabel;
  isCorrect: boolean;
}

interface AttemptRow {
  id: number;
  deck_id: number;
  mode: AttemptMode;
  style: AttemptStyle;
  started_at: string;
  finished_at: string | null;
}

interface ScoreRow extends AttemptRow {
  total: number;
  answered: number;
  correct: number;
}

/** Attempt columns plus score counts. Cancelled questions never count. */
const SCORED_ATTEMPTS = `
  SELECT a.*,
    (SELECT COUNT(*) FROM questions q WHERE q.deck_id = a.deck_id AND q.is_cancelled = 0) AS total,
    (SELECT COUNT(*) FROM attempt_answers aa JOIN questions q ON q.id = aa.question_id
       WHERE aa.attempt_id = a.id AND q.is_cancelled = 0) AS answered,
    (SELECT COALESCE(SUM(aa.is_correct), 0) FROM attempt_answers aa JOIN questions q ON q.id = aa.question_id
       WHERE aa.attempt_id = a.id AND q.is_cancelled = 0) AS correct
  FROM attempts a`;

const toAttempt = (row: AttemptRow): Attempt => ({
  id: row.id,
  deckId: row.deck_id,
  mode: row.mode,
  style: row.style,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
});

/** Starts a fresh attempt. Resetting a deck is just starting another one; old attempts stay. */
export async function startAttempt(
  db: DatabaseClient,
  deckId: number,
  mode: AttemptMode,
  style: AttemptStyle = 'practice',
): Promise<number> {
  const result = await db.runAsync(
    'INSERT INTO attempts (deck_id, mode, style, started_at) VALUES (?, ?, ?, ?)',
    deckId,
    mode,
    style,
    new Date().toISOString(),
  );
  return result.lastInsertRowId;
}

export async function getAttempt(db: DatabaseClient, attemptId: number): Promise<Attempt | null> {
  const row = await db.getFirstAsync<AttemptRow>('SELECT * FROM attempts WHERE id = ?', attemptId);
  return row ? toAttempt(row) : null;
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

export async function getAttemptAnswers(db: DatabaseClient, attemptId: number): Promise<AttemptAnswer[]> {
  const rows = await db.getAllAsync<{ question_id: number; selected_option: OptionLabel; is_correct: number }>(
    'SELECT question_id, selected_option, is_correct FROM attempt_answers WHERE attempt_id = ?',
    attemptId,
  );
  return rows.map((row) => ({
    questionId: row.question_id,
    selectedOption: row.selected_option,
    isCorrect: row.is_correct === 1,
  }));
}

export async function finishAttempt(db: DatabaseClient, attemptId: number): Promise<void> {
  await db.runAsync(
    'UPDATE attempts SET finished_at = ? WHERE id = ? AND finished_at IS NULL',
    new Date().toISOString(),
    attemptId,
  );
}

export async function getAttemptSummary(db: DatabaseClient, attemptId: number): Promise<AttemptSummary> {
  const row = await db.getFirstAsync<ScoreRow>(`${SCORED_ATTEMPTS} WHERE a.id = ?`, attemptId);
  if (!row) throw new Error(`Attempt ${attemptId} not found.`);
  return { attemptId, total: row.total, answered: row.answered, correct: row.correct, incorrect: row.answered - row.correct };
}

/** Attempts of a deck, newest first. */
export async function listAttempts(db: DatabaseClient, deckId: number): Promise<Attempt[]> {
  const rows = await db.getAllAsync<AttemptRow>(
    'SELECT * FROM attempts WHERE deck_id = ? ORDER BY started_at DESC, id DESC',
    deckId,
  );
  return rows.map(toAttempt);
}

/** Attempts of a deck with their scores, newest first. */
export async function listAttemptSummaries(db: DatabaseClient, deckId: number): Promise<AttemptWithScore[]> {
  const rows = await db.getAllAsync<ScoreRow>(
    `${SCORED_ATTEMPTS} WHERE a.deck_id = ? ORDER BY a.started_at DESC, a.id DESC`,
    deckId,
  );
  return rows.map((row) => ({
    ...toAttempt(row),
    total: row.total,
    answered: row.answered,
    correct: row.correct,
    incorrect: row.answered - row.correct,
  }));
}

/**
 * One-tap entry into a deck: continues the newest unfinished attempt, otherwise starts a fresh
 * Focus attempt. Without `style` any unfinished attempt matches and a new one is Practice;
 * with `style` only an unfinished attempt of that style is continued.
 */
export async function findOrStartAttempt(db: DatabaseClient, deckId: number, style?: AttemptStyle): Promise<number> {
  const open = (await listAttempts(db, deckId)).find(
    (attempt) => attempt.finishedAt === null && (style === undefined || attempt.style === style),
  );
  return open ? open.id : startAttempt(db, deckId, 'focus', style ?? 'practice');
}
