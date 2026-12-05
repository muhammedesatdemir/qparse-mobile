---
name: pdf-parser
description: Domain rules for developing the pure-TypeScript two-column exam PDF parser in src/core/parser. Use when writing or changing parser code or its tests.
---

# PDF Parser Rules

The parser turns positioned text items into typed questions. It is pure, deterministic,
and tested only with synthetic data.

## Input / Output

- Input: `TextItem[]` per page: `{ text, x, y, width, height, rotation }`, plus page size.
- Output: `{ questions: Question[], answerKey, warnings }`. Never throw on bad layout;
  return `warnings` instead.

## Pipeline (in order)

1. **Drop rotated / skewed text.** Discard items with `rotation != 0` (or skew beyond a
   small epsilon) first. This removes diagonal watermarks before they pollute lines.
2. **Crop margins.** Drop items inside the top header band and bottom footer band, as
   fractions of page height (start with ~7% top, ~6% bottom). Keep thresholds as named
   constants in one config object, not scattered literals.
3. **Column detection.** Find the vertical gutter near the page's middle axis using an
   XY-Cut style projection on item X-extents. If a clear gutter exists, emit the left
   column top-to-bottom, then the right. If not, fall back to a single column silently.
4. **Line building.** Group items by Y within a tolerance, sort by X, join into lines.
5. **Sequence-aware state machine.** States: `seekQuestion`, `inStem`, `inOption`.
   - Accept a question marker (`N.` / `N)`) only if `N == lastNumber + 1`
     (or the first expected number). This rejects in-text numbers like "1923.".
   - Accept option markers `A`-`E` only in order (A, then B, ...). A marker out of
     sequence is treated as continuation text.
   - Wrapped lines append to the current stem or option.
6. **Answer key.** On the last page(s), locate the key table. Match question number to
   answer by X-coordinate column alignment (numbers row vs letters row, or paired cells).
   Then read footnotes below the table (updated or cancelled questions) and apply them as
   overrides: changed answer, or question marked cancelled.
7. **Merge.** Attach answers to questions; add a warning for any question without an
   answer or any answer without a question.

## Hard Constraints

- No imports from `react`, `react-native`, `expo-*`, `pdf.js`, or Node built-ins.
- No I/O, no globals, no randomness, no clock. Same input gives same output.
- Keep each stage a separate small function in its own module (`rotation`, `margins`,
  `columns`, `lines`, `questions`, `answerKey`) so each is unit-testable alone.

## Testing

- Every behavior change needs a Vitest test in the same task.
- Build fixtures from synthetic `TextItem[]` literals first; synthetic PDFs go in
  `tests/fixtures/synthetic/` only.
- Cover at minimum: watermark removal, header/footer crop, two-column and single-column
  fallback, "1923." false positive, out-of-order option marker, answer-key alignment,
  footnote override and cancellation.
- Fixture text is made-up placeholder content. Never use real questions or real
  institution names.
