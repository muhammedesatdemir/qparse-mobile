import type { OptionLabel, ParsedOption, SourcePages } from '../core/parser/types';
import type { DatabaseClient } from './client';
import { getSetting, setSetting } from './settings';

/** Content a Smart Repair writes into a question. */
export interface RepairedFields {
  text: string;
  options: ParsedOption[];
  correctOption: OptionLabel | null;
  isCancelled: boolean;
}

export interface RepairPlan {
  updates: (RepairedFields & { id: number })[];
  additions: (RepairedFields & { number: number })[];
}

export interface RepairAccessState {
  freeSmartRepairUsed: boolean;
  smartRepairCredits: number;
  /** Local day (`YYYY-MM-DD`) on which the no-ad fallback was last used. */
  lastFallbackDay: string | null;
}

interface QuestionRow {
  id: number;
  deck_id: number;
  number: number;
  text: string;
  options: string;
  correct_option: OptionLabel | null;
  explanation: string | null;
  is_cancelled: number;
  edited: number;
}

export interface DeckSource {
  pages: SourcePages;
  /** The on-device read left traces of shifted or lost text. */
  lowConfidence: boolean;
  suggestionDismissed: boolean;
  /** Question pages already covered by a successful repair; answer key pages are not listed. */
  repairedQuestionPages: number[];
  repairTurnsUsed: number;
}

export async function saveDeckSource(db: DatabaseClient, deckId: number, pages: SourcePages, lowConfidence = false): Promise<void> {
  await db.runAsync(
    'INSERT OR REPLACE INTO deck_sources (deck_id, question_pages, key_pages, low_confidence) VALUES (?, ?, ?, ?)',
    deckId,
    JSON.stringify(pages.questions),
    JSON.stringify(pages.answerKey),
    lowConfidence ? 1 : 0,
  );
}

export async function getDeckSource(db: DatabaseClient, deckId: number): Promise<DeckSource | null> {
  const row = await db.getFirstAsync<{
    question_pages: string;
    key_pages: string;
    low_confidence: number;
    suggestion_dismissed: number;
    repaired_question_pages: string;
    repair_turns_used: number;
  }>(
    'SELECT question_pages, key_pages, low_confidence, suggestion_dismissed, repaired_question_pages, repair_turns_used FROM deck_sources WHERE deck_id = ?',
    deckId,
  );
  if (!row) return null;
  return {
    pages: { questions: JSON.parse(row.question_pages) as number[], answerKey: JSON.parse(row.key_pages) as number[] },
    lowConfidence: row.low_confidence === 1,
    suggestionDismissed: row.suggestion_dismissed === 1,
    repairedQuestionPages: JSON.parse(row.repaired_question_pages) as number[],
    repairTurnsUsed: row.repair_turns_used,
  };
}

export async function dismissRepairSuggestion(db: DatabaseClient, deckId: number): Promise<void> {
  await db.runAsync('UPDATE deck_sources SET suggestion_dismissed = 1 WHERE deck_id = ?', deckId);
}

/** Recorded verdicts follow the stored key; without a key nothing counts as correct. */
async function rescore(db: DatabaseClient, questionId: number, correct: OptionLabel | null): Promise<void> {
  await db.runAsync('UPDATE attempt_answers SET is_correct = COALESCE(selected_option = ?, 0) WHERE question_id = ?', correct, questionId);
}

const recount = (db: DatabaseClient, deckId: number) =>
  db.runAsync('UPDATE decks SET question_count = (SELECT COUNT(*) FROM questions WHERE deck_id = ?) WHERE id = ?', deckId, deckId);

const questionRows = (db: DatabaseClient, deckId: number) =>
  db.getAllAsync<QuestionRow>('SELECT * FROM questions WHERE deck_id = ? ORDER BY number', deckId);

async function recordTurn(db: DatabaseClient, deckId: number, pages: number[]): Promise<void> {
  const before = (await getDeckSource(db, deckId))?.repairedQuestionPages ?? [];
  const covered = [...new Set([...before, ...pages])].sort((a, b) => a - b);
  await db.runAsync(
    'UPDATE deck_sources SET repaired_question_pages = ?, repair_turns_used = repair_turns_used + 1 WHERE deck_id = ?',
    JSON.stringify(covered),
    deckId,
  );
}

/**
 * Records a successful repair turn over `pages`, and when there is something to change backs the questions up
 * and applies the plan. All in one transaction. Reverting restores questions, never the turn or the pages.
 */
export async function applyRepair(db: DatabaseClient, deckId: number, plan: RepairPlan, pages: number[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    await recordTurn(db, deckId, pages);
    // Nothing to change: no new backup, an earlier one still leads back.
    if (plan.updates.length + plan.additions.length === 0) return;
    await db.runAsync(
      'INSERT OR REPLACE INTO repair_backups (deck_id, questions, created_at) VALUES (?, ?, ?)',
      deckId,
      JSON.stringify(await questionRows(db, deckId)),
      new Date().toISOString(),
    );
    // Rows are updated in place so that ids, and with them the attempt history, survive.
    for (const q of plan.updates) {
      await db.runAsync(
        'UPDATE questions SET text = ?, options = ?, correct_option = ?, is_cancelled = ? WHERE id = ? AND deck_id = ?',
        q.text,
        JSON.stringify(q.options),
        q.correctOption,
        q.isCancelled ? 1 : 0,
        q.id,
        deckId,
      );
      await rescore(db, q.id, q.correctOption);
    }
    for (const q of plan.additions) {
      await db.runAsync(
        'INSERT INTO questions (deck_id, number, text, options, correct_option, is_cancelled) VALUES (?, ?, ?, ?, ?, ?)',
        deckId,
        q.number,
        q.text,
        JSON.stringify(q.options),
        q.correctOption,
        q.isCancelled ? 1 : 0,
      );
    }
    await recount(db, deckId);
  });
}

export async function hasRepairBackup(db: DatabaseClient, deckId: number): Promise<boolean> {
  return (await db.getFirstAsync('SELECT deck_id FROM repair_backups WHERE deck_id = ?', deckId)) !== null;
}

/** Restores the questions as they were before the last repair. Returns `false` when there is no backup. */
export async function revertRepair(db: DatabaseClient, deckId: number): Promise<boolean> {
  const backup = await db.getFirstAsync<{ questions: string }>('SELECT questions FROM repair_backups WHERE deck_id = ?', deckId);
  if (!backup) return false;
  const rows = JSON.parse(backup.questions) as QuestionRow[];
  const kept = new Set(rows.map((row) => row.id));

  await db.withTransactionAsync(async () => {
    for (const current of await questionRows(db, deckId)) {
      if (!kept.has(current.id)) await db.runAsync('DELETE FROM questions WHERE id = ?', current.id);
    }
    for (const row of rows) {
      await db.runAsync(
        'UPDATE questions SET text = ?, options = ?, correct_option = ?, explanation = ?, is_cancelled = ?, edited = ? WHERE id = ?',
        row.text,
        row.options,
        row.correct_option,
        row.explanation,
        row.is_cancelled,
        row.edited,
        row.id,
      );
      await rescore(db, row.id, row.correct_option);
    }
    await recount(db, deckId);
    await db.runAsync('DELETE FROM repair_backups WHERE deck_id = ?', deckId);
  });
  return true;
}

export async function getRepairAccess(db: DatabaseClient): Promise<RepairAccessState> {
  const credits = Number(await getSetting(db, 'smart_repair_credits'));
  return {
    freeSmartRepairUsed: (await getSetting(db, 'free_smart_repair_used')) === '1',
    smartRepairCredits: Number.isInteger(credits) && credits > 0 ? credits : 0,
    lastFallbackDay: await getSetting(db, 'smart_repair_fallback_day'),
  };
}

export async function setRepairAccess(db: DatabaseClient, state: RepairAccessState): Promise<void> {
  await setSetting(db, 'free_smart_repair_used', state.freeSmartRepairUsed ? '1' : '0');
  await setSetting(db, 'smart_repair_credits', String(state.smartRepairCredits));
  if (state.lastFallbackDay) await setSetting(db, 'smart_repair_fallback_day', state.lastFallbackDay);
}
