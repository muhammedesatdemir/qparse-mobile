import type { DatabaseClient } from './client';

/** Ordered schema steps. Entry `i` upgrades `user_version` from `i` to `i + 1`. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE decks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    source_name TEXT NOT NULL,
    question_count INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    text TEXT NOT NULL,
    options TEXT NOT NULL,
    correct_option TEXT CHECK (correct_option IN ('A','B','C','D','E')),
    is_cancelled INTEGER NOT NULL DEFAULT 0,
    edited INTEGER NOT NULL DEFAULT 0,
    UNIQUE (deck_id, number)
  );

  CREATE TABLE attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('focus','list')),
    started_at TEXT NOT NULL,
    finished_at TEXT
  );

  CREATE TABLE attempt_answers (
    attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    selected_option TEXT NOT NULL CHECK (selected_option IN ('A','B','C','D','E')),
    is_correct INTEGER NOT NULL,
    answered_at TEXT NOT NULL,
    PRIMARY KEY (attempt_id, question_id)
  );

  CREATE INDEX idx_attempts_deck ON attempts(deck_id);
  CREATE INDEX idx_attempt_answers_question ON attempt_answers(question_id);
  `,
  // v2: inline solution text of a question.
  'ALTER TABLE questions ADD COLUMN explanation TEXT;',
  // v3: practice (instant feedback) or exam (hidden until finished) attempts.
  "ALTER TABLE attempts ADD COLUMN style TEXT NOT NULL DEFAULT 'practice' CHECK (style IN ('practice','exam'));",
  // v4: small key/value store for user preferences (language, welcome flag).
  'CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
  // v5: Smart Repair: the PDF pages behind a deck, and the questions as they were before the last repair.
  `
  CREATE TABLE deck_sources (
    deck_id INTEGER PRIMARY KEY REFERENCES decks(id) ON DELETE CASCADE,
    question_pages TEXT NOT NULL,
    key_pages TEXT NOT NULL
  );

  CREATE TABLE repair_backups (
    deck_id INTEGER PRIMARY KEY REFERENCES decks(id) ON DELETE CASCADE,
    questions TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
  // v6: one repair per deck, and whether to suggest it while solving.
  `
  ALTER TABLE deck_sources ADD COLUMN low_confidence INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE deck_sources ADD COLUMN suggestion_dismissed INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE deck_sources ADD COLUMN repaired_at TEXT;
  UPDATE deck_sources SET repaired_at = (SELECT created_at FROM repair_backups b WHERE b.deck_id = deck_sources.deck_id);
  `,
  // v7: up to two repair turns per deck. Decks repaired before count one turn over the pages that rule sent:
  // all of them when they fitted in six, else the first ones beside (at most two) key pages. `repaired_at` is unused.
  `
  ALTER TABLE deck_sources ADD COLUMN repaired_question_pages TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE deck_sources ADD COLUMN repair_turns_used INTEGER NOT NULL DEFAULT 0;
  UPDATE deck_sources SET repair_turns_used = 1, repaired_question_pages = CASE
    WHEN json_array_length(question_pages) + (SELECT COUNT(*) FROM json_each(deck_sources.key_pages) k
      WHERE k.value NOT IN (SELECT value FROM json_each(deck_sources.question_pages))) <= 6 THEN question_pages
    ELSE (SELECT json_group_array(q.value) FROM json_each(deck_sources.question_pages) q
      WHERE q.value NOT IN (SELECT value FROM json_each(deck_sources.key_pages) WHERE key < 2)
        AND (SELECT COUNT(*) FROM json_each(deck_sources.question_pages) e WHERE e.key <= q.key
          AND e.value NOT IN (SELECT value FROM json_each(deck_sources.key_pages) WHERE key < 2))
          <= 6 - MIN(json_array_length(deck_sources.key_pages), 2))
    END
  WHERE repaired_at IS NOT NULL;
  `,
  // v8: the course a deck belongs to; NULL means none.
  'ALTER TABLE decks ADD COLUMN category TEXT;',
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Brings the database to the latest schema (or to `target`, for tests). Safe to call on every launch. */
export async function migrate(db: DatabaseClient, target: number = SCHEMA_VERSION): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current >= target) return;

  await db.withTransactionAsync(async () => {
    for (let version = current; version < target; version++) {
      await db.execAsync(MIGRATIONS[version] ?? '');
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    }
  });
}
