# QSlice Specification (v1)

## 1. Problem & Solution

Digital exam PDFs are hard to practice with: two-column layout, answers on the last
page, no instant feedback, no way to retry cleanly. Existing tools are server-based
and require uploading files.

**Solution:** a mobile app that parses a PDF the user already owns, entirely on-device,
into discrete questions with options and a matched answer key. The user solves them one
by one, gets instant feedback, and can reset to try again while keeping history.

## 2. Architecture Decisions

**On-device first, offline-first**
- Privacy: import and quizzing never upload anything. No account. The one exception is Smart Repair (section 7), started by the user.
- Cost: on-device parsing is free; Smart Repair is the only paid path and is capped per request.
- Copyright: the app hosts no content; it processes files the user supplies.
- Reliability: everything except Smart Repair works without a connection after install.

**Pure TypeScript parser core**
- Deterministic function: coordinate text items in, typed questions out.
- No React Native / Expo / pdf.js dependency, so it is fast to unit test with Vitest
  using synthetic fixtures, and portable to any JS runtime.
- The only platform-specific piece is a thin offline `pdf.js` bridge that emits
  text items with coordinates.

```
Local PDF -> Offline Extractor (pdf.js) -> Pure TS Parser -> SQLite -> Quiz UI
```

## 3. MVP (v1) Features

1. **PDF import:** pick a local file; extract text items with coordinates offline.
2. **Parsing:** two-column to reading-order conversion, question and `A-E` option
   detection, answer-key table matching (including update/cancel footnotes).
3. **Focus mode:** one question at a time.
4. **List mode:** scrollable list of all questions.
5. **Instant validation:** immediate correct/incorrect feedback on selection.
6. **History-preserving reset:** start a new attempt; previous attempts are kept.
7. **In-app quick fix:** edit a question's text, options, or correct answer when the
   parser got it wrong.
8. **Several tests in one PDF (v1.2):** when numbering restarts at 1 (shuffled booklets, separate unit tests),
   the user imports the first block only or every block as its own deck, each with its own answer key and source
   pages. A block whose key cannot be told apart gets none. A single test imports without any question.
9. **Deck name and course (v1.3):** from the library `•••` menu a deck can be renamed and put in one course, or taken
   out of it; importing asks nothing new. Once a deck has a course, chips above the library filter by it (all, each
   course, decks without one). Courses are flat: no folders, no several tags, no bulk editing. Renaming changes
   only the shown name, never the source file name or the stored PDF.

## 4. Non-Goals & Post-MVP

> **Strict v1 Lock:** Do not add unused tables, placeholder columns, or speculative abstractions for post-MVP items during v1.

**Not in v1:**

- Authentication, sync, or any cloud storage (the Smart Repair relay stores nothing).
- OCR on iOS or in Expo Go (on-device OCR ships for Android native builds only, see Phase 5A).
- Image / table cropping and rendering.
- Social or sharing features, bundled or downloadable exam content.

**Post-MVP (planned, not built):**
- **v1.1:** Wrong Answers Pool: cross-deck retry of missed questions, derived from existing `attempt_answers` without schema bloat.
- **v2:** Visual Question Cropping (tables, figures, formulas) and OCR on iOS.

## 5. SQLite Data Model (summary)

| Table | Purpose | Key columns |
|---|---|---|
| `decks` | One imported PDF | `id`, `title`, `category` (course, nullable), `source_name`, `question_count`, `created_at` |
| `questions` | Parsed question | `id`, `deck_id`, `number`, `text`, `options` (JSON `A-E`), `correct_option`, `explanation`, `is_cancelled`, `edited` |
| `attempts` | One run through a deck | `id`, `deck_id`, `mode` (`focus`/`list`), `style` (`practice`/`exam`), `started_at`, `finished_at` |
| `attempt_answers` | User's answer per question | `attempt_id`, `question_id`, `selected_option`, `is_correct`, `answered_at` |

| `app_settings` | User preferences | `key` (`locale`, `welcome_seen`), `value` |

| `deck_sources` | PDF pages behind a deck and its repair state | `deck_id`, `question_pages`, `key_pages`, `low_confidence`, `suggestion_dismissed`, `repaired_question_pages`, `repair_turns_used` |
| `repair_backups` | Questions before the last repair | `deck_id`, `questions` (JSON), `created_at` |

Relations: `decks 1-N questions`, `decks 1-N attempts`, `attempts 1-N attempt_answers`.
Schema versioning uses `PRAGMA user_version`; deleting a deck cascades to all its rows. Reset = insert a new `attempts` row; old rows are never deleted. A private copy of each imported PDF is kept in the app sandbox for Smart Repair and deleted with its deck.

## 6. Roadmap

| Phase | Scope |
|---|---|
| 1. Repo & Specs | `.gitignore`, `CLAUDE.md`, spec, parser skill, README |
| 2. Pure-TS Parser + Synthetic Tests | `src/core/parser`, Vitest, synthetic fixtures |
| 3. Expo Skeleton + SQLite | Expo app shell, `expo-sqlite` schema and storage layer |
| 4. Offline PDF Bridge + Quiz UI | Local `pdf.js` extractor, import flow, Focus/List and Practice/Exam modes, TR/EN UI (`src/i18n`), one-tap deck start, first-run welcome with a 5-question synthetic sample, 25 MB PDF limit |
| 5A. Native Android + On-Device OCR | Local Expo module `modules/qslice-ocr` (`PdfRenderer` + bundled ML Kit Latin text recognition, fully offline). Scanned PDFs (no text layer) get a page-range picker; OCR lines are converted to `RawPage` by `src/pdf/ocrAdapter.ts` and parsed by the same pure-TS parser, hardened against OCR noise. Requires a development build (`npx expo run:android`); Expo Go keeps the "scanned PDF" notice |
| 5B. Release Prep (v1.0.0) | Brand icon, adaptive icon and splash (`assets/`, `app.json`), Apache-2.0 `LICENSE`, `PRIVACY_POLICY.md` (zero data collection), in-app "About, privacy and limits" modal, honest store listing draft (`docs/STORE_LISTING.md`), release `.aab` (`docs/RELEASE.md`). Version 1.0.0, `versionCode` 1 |
| 6. Smart Repair | Optional second layer on top of the on-device parser (section 7) |

## 7. Smart Repair

- **Two to five turns per deck**, by length: `min(5, max(2, ceil(question pages / 5)))`. A turn sends the answer key pages plus the next question pages not repaired yet,
  six pages at most. A successful turn (also one that found nothing) records its question pages, so they are never
  sent again. The deck locks when every question page is covered or all its turns are used; a revert returns neither.
- **Entry points:** review screen strip, question edit modal, quiz and library `•••` menus, and a closable hint
  while solving, shown only when the on-device read left traces of damage. All open the same confirm sheet.
  Decks split from one file share that verdict; closing the hint and counting turns stay per deck.
- **Waiting for an ad:** a cancellable dialog covers the load. Cancelling shows no ad and consumes nothing.
- **Long booklets:** the confirm sheet lists the pages of the turn, what a next turn can take and what no turn
  reaches (to be edited by hand).
- **User-started only.** At most 6 pages (active booklet plus answer key) are rendered on the device (long side
  1300 px, JPEG 78) and sent to `POST /repair` of the Cloudflare Worker in `worker/`.
- **Worker:** client header check, per-IP rate limit, OpenAI `gpt-6-luna` with a strict JSON schema, nothing stored.
- **Merge:** hand-edited questions are never overwritten; the answer changes only when the printed key says so;
  lost questions are added. The previous questions are backed up and can be restored.
- **Access:** first repair free, then one rewarded ad per repair (Google AdMob). If no ad loads, one repair a day, but only
  after a connection check (3 s limit, empty request to the Worker); offline gives nothing and says so.
  A right is consumed only after a successful repair.
- **Layers:** `src/repair/` (rules, network, ads), `src/config/aiRepair.ts` (settings), Android builds only.

