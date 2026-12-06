# QSlice Specification (v1)

## 1. Problem & Solution

Digital exam PDFs are hard to practice with: two-column layout, answers on the last
page, no instant feedback, no way to retry cleanly. Existing tools are server-based
and require uploading files.

**Solution:** a mobile app that parses a PDF the user already owns, entirely on-device,
into discrete questions with options and a matched answer key. The user solves them one
by one, gets instant feedback, and can reset to try again while keeping history.

## 2. Architecture Decisions

**100% on-device, offline-first**
- Privacy: files never leave the phone. No account, no upload.
- Cost: no servers to run or scale ($0 operating cost).
- Copyright: the app hosts no content; it processes files the user supplies.
- Reliability: works without a connection after install.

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

## 4. Non-Goals & Post-MVP

> **Strict v1 Lock:** Do not add unused tables, placeholder columns, or speculative abstractions for post-MVP items during v1.

**Not in v1:**

- Cloud backend, authentication, or sync.
- OCR on iOS or in Expo Go (on-device OCR ships for Android native builds only, see Phase 5A).
- Image / table cropping and rendering.
- Social or sharing features, bundled or downloadable exam content.

**Post-MVP (planned, not built):**
- **v1.1:** Wrong Answers Pool: cross-deck retry of missed questions, derived from existing `attempt_answers` without schema bloat.
- **v2:** Visual Question Cropping (tables, figures, formulas) and OCR on iOS.

## 5. SQLite Data Model (summary)

| Table | Purpose | Key columns |
|---|---|---|
| `decks` | One imported PDF | `id`, `title`, `source_name`, `question_count`, `created_at` |
| `questions` | Parsed question | `id`, `deck_id`, `number`, `text`, `options` (JSON `A-E`), `correct_option`, `explanation`, `is_cancelled`, `edited` |
| `attempts` | One run through a deck | `id`, `deck_id`, `mode` (`focus`/`list`), `style` (`practice`/`exam`), `started_at`, `finished_at` |
| `attempt_answers` | User's answer per question | `attempt_id`, `question_id`, `selected_option`, `is_correct`, `answered_at` |

| `app_settings` | User preferences | `key` (`locale`, `welcome_seen`), `value` |

Relations: `decks 1-N questions`, `decks 1-N attempts`, `attempts 1-N attempt_answers`.
Schema versioning uses `PRAGMA user_version`; deleting a deck cascades to all its rows. Reset = insert a new `attempts` row; old rows are never deleted. The PDF itself is not stored.

## 6. Roadmap

| Phase | Scope |
|---|---|
| 1. Repo & Specs | `.gitignore`, `CLAUDE.md`, spec, parser skill, README |
| 2. Pure-TS Parser + Synthetic Tests | `src/core/parser`, Vitest, synthetic fixtures |
| 3. Expo Skeleton + SQLite | Expo app shell, `expo-sqlite` schema and storage layer |
| 4. Offline PDF Bridge + Quiz UI | Local `pdf.js` extractor, import flow, Focus/List and Practice/Exam modes, TR/EN UI (`src/i18n`), one-tap deck start, first-run welcome with a 5-question synthetic sample, 25 MB PDF limit |
| 5A. Native Android + On-Device OCR | Local Expo module `modules/qslice-ocr` (`PdfRenderer` + bundled ML Kit Latin text recognition, fully offline). Scanned PDFs (no text layer) get a page-range picker; OCR lines are converted to `RawPage` by `src/pdf/ocrAdapter.ts` and parsed by the same pure-TS parser, hardened against OCR noise. Requires a development build (`npx expo run:android`); Expo Go keeps the "scanned PDF" notice |
| 5B. Release Prep (v1.0.0) | Brand icon, adaptive icon and splash (`assets/`, `app.json`), Apache-2.0 `LICENSE`, `PRIVACY_POLICY.md` (zero data collection), in-app "About, privacy and limits" modal, honest store listing draft (`docs/STORE_LISTING.md`), release `.aab` (`docs/RELEASE.md`). Version 1.0.0, `versionCode` 1 |
