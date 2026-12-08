# CLAUDE.md (QSlice)

## Project

QSlice turns a user's own two-column digital exam PDF into an interactive,
resettable quiz. Parsing runs on-device and offline. The one online feature is the optional,
user-started Smart Repair (`worker/`, `src/repair/`, see `docs/SPEC.md` section 7).

Stack: React Native (Expo) + TypeScript, `expo-sqlite`, a pure-TS parser core,
and a bundled offline `pdf.js` used only to extract text coordinates.

Full spec: `docs/SPEC.md`. Parser rules: `.claude/skills/pdf-parser/SKILL.md`.

## Architecture Boundaries

Three layers. Dependencies point downward only.

1. **UI** (`app/`, `src/ui/`): screens and components. No parsing logic, no raw SQL.
2. **Storage** (`src/storage/`): the only layer that touches `expo-sqlite`.
3. **Parser core** (`src/core/parser/`): pure TypeScript.
   - Input: plain text items with coordinates. Output: plain typed objects.
   - MUST NOT import `react`, `react-native`, `expo-*`, `pdf.js`, or Node APIs.
   - Must run unchanged under Vitest.

The PDF extractor (`src/pdf/`) is a thin bridge: PDF in, coordinate items out.
`pdf.js` runs inside a hidden WebView from an inline page: no CDN, no network, no web worker.
`src/pdf/generated/` is built from `pdfjs-dist` by `npm install` (postinstall); never edit or commit it.

## Commands

- `npm test` (Vitest), `npm run typecheck` (tsc). Both must pass before finishing a task.
- Storage tests run on Node's built-in `node:sqlite`; import storage modules directly, not the barrel (it pulls in `expo-sqlite`).

## Git Rules

- NEVER run `git add`, `git commit`, `git push`, or any command that changes git history.
  The user does all git operations manually.
- At the end of every task, suggest ONE short English Conventional Commit line, e.g.
  `chore: init project specs and claude workflow`.

## Security & Copyright Rules

- Never add a real or copyrighted exam PDF, real question text, or any real
  institution/exam-board/brand name to the repo (code, tests, docs, fixtures, commits).
- Tests use synthetic mock data only. Synthetic PDFs live in `tests/fixtures/synthetic/`.
- Never hardcode secrets, tokens, or keys. Never read or commit `.env*` or signing files.
- The app ships with zero exam content. Users import their own files locally.
- No network calls with user content, except Smart Repair when the user starts it. No first-party telemetry or analytics.
- The OpenAI key exists only as a Worker secret, never in the app or the repo.

## Quality Rules

- YAGNI: build only what `docs/SPEC.md` v1 lists. No speculative abstractions,
  plugin systems, or extra dependencies without a concrete need.
- Any change to parser behavior requires a unit test (Vitest) in the same task.
- Keep files small and focused (aim under ~200 lines). Split by responsibility.
- Prefer plain functions and typed data over classes and frameworks.
- Strict TypeScript. No `any` without a comment explaining why.
- Code, comments, docs, and commit messages are written in English.

## Workflow

- Work one phase at a time (see roadmap in `docs/SPEC.md`). Do not start the next phase early.
- Do not install dependencies or scaffold code outside the current phase's scope.
- Before finishing: tests pass, no new secrets or PDFs, then give the commit line.
