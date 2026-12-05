# qparse-mobile Specification (v1)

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

## 4. Non-Goals (not in v1)

- Cloud backend, authentication, or sync.
- OCR fallback for scanned PDFs (planned v2).
- Image / table cropping and rendering (planned v2).
- Social or sharing features, bundled or downloadable exam content.

## 5. SQLite Data Model (summary)

| Table | Purpose | Key columns |
|---|---|---|
| `decks` | One imported PDF | `id`, `title`, `created_at`, `question_count` |
| `questions` | Parsed question | `id`, `deck_id`, `number`, `text`, `options` (JSON `A-E`), `correct_option`, `edited` |
| `attempts` | One run through a deck | `id`, `deck_id`, `started_at`, `finished_at` |
| `attempt_answers` | User's answer per question | `attempt_id`, `question_id`, `selected_option`, `is_correct`, `answered_at` |

Relations: `decks 1-N questions`, `decks 1-N attempts`, `attempts 1-N attempt_answers`.
Reset = insert a new `attempts` row; old rows are never deleted. The PDF itself is not stored.

## 6. Roadmap

| Phase | Scope |
|---|---|
| 1. Repo & Specs | `.gitignore`, `CLAUDE.md`, spec, parser skill, README |
| 2. Pure-TS Parser + Synthetic Tests | `src/core/parser`, Vitest, synthetic fixtures |
| 3. Expo Skeleton + SQLite | Expo app shell, `expo-sqlite` schema and storage layer |
| 4. Offline PDF Bridge + Quiz UI | Local `pdf.js` extractor, import flow, Focus/List modes |
| 5. Polish & Release Prep | Quick-fix editing, error states, performance, store assets |
