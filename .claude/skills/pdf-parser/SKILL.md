---
name: pdf-parser
description: Domain rules for developing the pure-TypeScript two-column exam PDF parser in src/core/parser. Use when writing or changing parser code or its tests.
---

# PDF Parser Rules

The parser turns positioned text items into typed questions. It is pure, deterministic,
and tested only with synthetic data. Contract: `src/core/parser/types.ts`.

## Input / Output

- Input: `parseExam(pages: RawPage[])`. `RawTextItem` mirrors pdf.js `getTextContent()`:
  `{ str, x, y, width, height, transform, hasEOL?, fontName? }`.
- Coordinates are PDF user space: origin bottom-left, larger `y` is higher on the page.
- Output: `ParsedExam` (`title`, `questions`, `metadata`, `warnings`). Never throw on bad
  layout; return warnings (exam-level on the exam, question-level on each question).
- All thresholds live in `config.ts`. No magic numbers elsewhere.

## Pipeline (module per stage)

1. **`filters.ts` - rotation.** Drop items whose `transform` shows rotation or skew above
   `maxTiltDegrees`. Removes diagonal watermarks before they pollute lines.
2. **`filters.ts` - margins.** Drop items in the header and footer bands (fractions of
   page height).
3. **`columns.ts` - XY-Cut.** Project item X-extents, find the widest empty strip near the
   page middle. Gutter found: full-width items above, left column, right column, remaining
   full-width items. No gutter: single group (silent fallback).
4. **`lines.ts` - lines.** Group by baseline within a tolerance, sort by X, add a space only
   at real gaps, NFC-normalize (Turkish letters).
5. **`questionParser.ts` - state machine** (`seekQuestion`, `inStem`, `inOption`).
   - A question marker (`N.` / `N)`) is accepted only if `N` is the next expected number,
     the current question already has options, and lookahead shows option `A)` comes next
     (no same-number marker first). This rejects "1923.", "2. aşama" and numbered wrap lines.
   - Option markers `A)`-`E)` are accepted only in order. Anything else is continuation text.
     Roman numeral premises (`I.`, `IV.`) are stem text.
6. **`answerKey.ts` - key.** Everything from the `CEVAP ANAHTARI` heading down (and all later
   pages) is key region, not question flow. Match a numbers row to the letters row below it
   by X-center alignment. Read footnotes below the table: answer updates and cancellations.
7. **`index.ts` - merge.** Apply overrides (cancelled wins), warn on missing key entries,
   key letters that are not parsed options, and key entries for unknown questions.

## Known Limits (v1)

- Expects one text item per key table cell and one line per footnote.
- Footnote and heading phrases are Turkish; keep them in the regex constants in `answerKey.ts`.
- A question with zero options swallows the next question (it has no `A)` to anchor on);
  the missing options are reported in warnings.

## Hard Constraints

- No imports from `react`, `react-native`, `expo-*`, `pdf.js`, or Node built-ins; no DOM.
- No I/O, no globals, no randomness, no clock. Same input gives same output.
- Keep each stage small and in its own module so it is unit-testable alone.

## Testing

- Every behavior change needs a Vitest test in the same task (`tests/parser/`).
- Build fixtures from synthetic `RawPage` data via `tests/parser/builders.ts`; synthetic PDFs
  go in `tests/fixtures/synthetic/` only.
- Keep covering: watermark removal, header/footer crop, two-column and single-column
  fallback, in-text numbers, Roman premises, Turkish characters, key alignment,
  footnote override and cancellation, blank page, missing option, missing key.
- Fixture text is made-up placeholder content. Never use real questions or institution names.
