import type { OptionLabel, ParsedExam, ParsedOption } from '../core/parser/types';
import { categoryKey, cleanCategory, cleanText, listCategories } from '../library/categories';
import type { DatabaseClient } from './client';

export interface Deck {
  id: number;
  title: string;
  /** Course the user put the deck in. */
  category: string | null;
  sourceName: string;
  questionCount: number;
  createdAt: string;
}

export interface StoredQuestion {
  id: number;
  deckId: number;
  number: number;
  text: string;
  options: ParsedOption[];
  correctOption: OptionLabel | null;
  /** Inline solution text, if the PDF had one. */
  explanation: string | null;
  isCancelled: boolean;
  /** True once the user has corrected this question in the app. */
  edited: boolean;
}

export interface QuestionPatch {
  text?: string;
  options?: ParsedOption[];
  correctOption?: OptionLabel | null;
  explanation?: string | null;
  isCancelled?: boolean;
}

interface DeckRow {
  id: number;
  title: string;
  category: string | null;
  source_name: string;
  question_count: number;
  created_at: string;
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

const toDeck = (row: DeckRow): Deck => ({
  id: row.id,
  title: row.title,
  category: row.category,
  sourceName: row.source_name,
  questionCount: row.question_count,
  createdAt: row.created_at,
});

const toQuestion = (row: QuestionRow): StoredQuestion => ({
  id: row.id,
  deckId: row.deck_id,
  number: row.number,
  text: row.text,
  options: JSON.parse(row.options) as ParsedOption[],
  correctOption: row.correct_option,
  explanation: row.explanation,
  isCancelled: row.is_cancelled === 1,
  edited: row.edited === 1,
});

/** Stores a parsed exam as a new deck in one transaction. Returns the deck id. */
export async function saveParsedExam(
  db: DatabaseClient,
  exam: ParsedExam,
  sourceName: string,
): Promise<number> {
  if (exam.questions.length === 0) throw new Error('Cannot save an exam without questions.');

  let deckId = 0;
  await db.withTransactionAsync(async () => {
    const deck = await db.runAsync(
      'INSERT INTO decks (title, source_name, question_count, created_at) VALUES (?, ?, ?, ?)',
      exam.title ?? sourceName,
      sourceName,
      exam.questions.length,
      new Date().toISOString(),
    );
    deckId = deck.lastInsertRowId;

    for (const q of exam.questions) {
      await db.runAsync(
        'INSERT INTO questions (deck_id, number, text, options, correct_option, explanation, is_cancelled) VALUES (?, ?, ?, ?, ?, ?, ?)',
        deckId,
        q.number,
        q.text,
        JSON.stringify(q.options),
        q.correctOption,
        q.explanation,
        q.isCancelled ? 1 : 0,
      );
    }
  });
  return deckId;
}

export async function listDecks(db: DatabaseClient): Promise<Deck[]> {
  const rows = await db.getAllAsync<DeckRow>('SELECT * FROM decks ORDER BY created_at DESC, id DESC');
  return rows.map(toDeck);
}

export async function getDeckWithQuestions(
  db: DatabaseClient,
  deckId: number,
): Promise<{ deck: Deck; questions: StoredQuestion[] } | null> {
  const deck = await db.getFirstAsync<DeckRow>('SELECT * FROM decks WHERE id = ?', deckId);
  if (!deck) return null;
  const rows = await db.getAllAsync<QuestionRow>(
    'SELECT * FROM questions WHERE deck_id = ? ORDER BY number',
    deckId,
  );
  return { deck: toDeck(deck), questions: rows.map(toQuestion) };
}

/**
 * Renames a deck and sets or clears its course. A course another deck already has keeps that spelling.
 * The source file name and everything tied to the deck id stay as they are.
 */
export async function updateDeck(
  db: DatabaseClient,
  deckId: number,
  changes: { title: string; category: string | null },
): Promise<void> {
  const title = cleanText(changes.title);
  if (title === '') throw new Error('A deck needs a name.');

  let category = cleanCategory(changes.category);
  if (category !== null) {
    const others = await db.getAllAsync<{ category: string }>(
      'SELECT category FROM decks WHERE id != ? AND category IS NOT NULL',
      deckId,
    );
    const key = categoryKey(category);
    category = listCategories(others.map((row) => row.category)).find((name) => categoryKey(name) === key) ?? category;
  }

  const result = await db.runAsync('UPDATE decks SET title = ?, category = ? WHERE id = ?', title, category, deckId);
  if (result.changes === 0) throw new Error(`Deck ${deckId} not found.`);
}

/** Deletes a deck; questions, attempts and answers go with it (ON DELETE CASCADE). */
export async function deleteDeck(db: DatabaseClient, deckId: number): Promise<void> {
  await db.runAsync('DELETE FROM decks WHERE id = ?', deckId);
}

/**
 * Applies a user correction to one question and marks it `edited`.
 * Changing the correct option re-scores answers already recorded for the question.
 */
export async function updateQuestion(
  db: DatabaseClient,
  questionId: number,
  patch: QuestionPatch,
): Promise<void> {
  const row = await db.getFirstAsync<QuestionRow>('SELECT * FROM questions WHERE id = ?', questionId);
  if (!row) throw new Error(`Question ${questionId} not found.`);

  const current = toQuestion(row);
  const text = patch.text ?? current.text;
  const options = patch.options ?? current.options;
  const correctOption = patch.correctOption === undefined ? current.correctOption : patch.correctOption;
  const explanation = patch.explanation === undefined ? current.explanation : patch.explanation;
  const isCancelled = patch.isCancelled ?? current.isCancelled;

  if (correctOption !== null && !options.some((option) => option.label === correctOption)) {
    throw new Error(`Correct option ${correctOption} is not among the question's options.`);
  }
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE questions SET text = ?, options = ?, correct_option = ?, explanation = ?, is_cancelled = ?, edited = 1 WHERE id = ?',
      text,
      JSON.stringify(options),
      correctOption,
      explanation,
      isCancelled ? 1 : 0,
      questionId,
    );
    // A corrected key also corrects the verdicts already recorded for this question.
    if (correctOption !== current.correctOption) {
      await db.runAsync(
        // Without a correct option the comparison is NULL, which the column rejects: nothing counts as correct.
        'UPDATE attempt_answers SET is_correct = COALESCE(selected_option = ?, 0) WHERE question_id = ?',
        correctOption,
        questionId,
      );
    }
  });
}
