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
   `maxTiltDegrees` (diagonal watermarks).
1b. **`layout.ts` / `furniture.ts` - layout IR and running text.** Items become `LayoutBlock`s in coordinate
   order (stream order is ignored). Text repeated at the same height in the top or bottom 12% of two or more
   pages is removed; question/option starts, key cells and key headings are protected. The fixed bands below
   remain as a narrow fallback.
2. **`filters.ts` - margins.** Header band is the top 5% of the page height, footer band the
   bottom 4% (baseline based). Real pages start body text near 94% of the height, so keep the
   header band thin. Footer-band text matching `footerKeepPattern` (compact answer key lines
   with `(100001)`-style ids) survives; copyright or page-number lines do not.
3. **`columns.ts` - XY-Cut.** Project item X-extents, find the widest empty strip near the
   page middle. Gutter found: full-width items above, left column, right column, remaining
   full-width items. A strip crossed by very few items still counts when both sides are well filled. No gutter: single group (silent fallback).
4. **`lines.ts` - lines.** Group by baseline within a tolerance, sort by X, add a space only
   at real gaps, NFC-normalize (Turkish letters).
5. **`answerKey.ts` - compact key split.** Body lines from the first compact key line
   (`Sıra-Cevap-...` header or `1-A-(100001)` entry, even when `9-` / `A-(100009)` wrap) onward
   are key text and never reach the question parser.
6. **`questionParser.ts` - state machine** (`seekQuestion`, `inStem`, `inOption`,
   `inExplanation`, `closed`).
   - Question markers: `1.`, `1)`, `1 )`. Option markers: `A)`, `A )`; an empty option text is
     valid and continues on the next lines. Roman numeral premises (`I.`, `IV.`) are stem text.
   - A question marker is accepted only if `N` is the next expected number, the current question
     already has options (or a solution), and lookahead shows option `A)` comes next before any
     same-number marker. This rejects "1923.", "2. aşama" and numbered wrap lines.
   - Options are accepted only in `A`-`E` order.
   - If the expected number never appears, a number up to `maxNumberGap` higher resynchronizes (with a
     warning). `N. Bu soru iptal edilmiştir` is skipped with a warning.
   - `segments.ts` splits booklets where numbering restarts at 1; `parseExam` reads only the first segment.
     `blocks.ts` (`parseExamBlocks`) reads every one, pairing keys by booklet letter, order or position, and never
     guesses. Pages shared by two blocks are left out of `sourcePages.questions`.
   - `lostQuestion.ts`: options starting over (`A)`, or `B)` with a lost `A`) after a line ending in `?` open a
     new question whose number was not read.
   - `options.ts` also splits side-by-side options with lost `)` (`splitBareOptions`), only for consistent sequences.
   - `Çözüm :` (case-insensitive) starts the explanation; it never joins an option. Known HTML
     tags are stripped, `<br>` becomes a line break.
   - `Doğru cevap X şıkkıdır.` sets `correctOption` and closes the block; later stray lines are
     dropped until the next question.
6b. **`options.ts` / `premises.ts` - repair.** Options fused into the last one (`C ... D) ... E) ...`) are cut apart in label order; Roman-numeral option lists only get look-alike fixes (`l`, `|`, `1` to `I`); a term stamp (`2025-2026 ...`) on the last option is dropped unless a sibling has a year range too. Stem premises are found by shape (first marker `I.`), renumbered in order, one per line, with the closing sentence last.
7. **`answerKey.ts` - key.** Table key: everything from the `CEVAP ANAHTARI` heading down is key
   region; match a numbers row to the letters row below: equal counts pair by index, otherwise by X-center and proximity (also side-by-side `1 B`). Compact key: regex over the
   joined key lines. Footnotes: answer updates and cancellations.
8. **`index.ts` - merge.** Priority: footnote update > key table/compact key > inline answer.
   Cancelled wins. Warn on missing key entries, letters outside the options, inline/key
   disagreement, and key entries for unknown questions.

## Text Quality Gate

`confidence.ts`: `isLowConfidence` gives one verdict for all decks saved from one file.

`readability.ts` / `quality.ts` flag unreadable blocks (per block and per `fontName`) and option markers without
text; `runs.ts` bounds each unreadable run (broken fonts misreport widths, so never trust `x + width`) and
`ocrMerge.ts` replaces only those items. Readable items are never removed or rewritten. The OCR call itself lives in `src/pdf/ocrRepair.ts`
(Android only). Judge readability by structure, never by a list of specific garbled strings.

## Known Limits (v1)

- Expects one text item per key table cell and one line per footnote.
- Footnote, heading, `Çözüm` and `Doğru cevap` phrases are Turkish; keep them in the regex constants.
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
- Keep covering: watermark removal, header/footer crop (94% first line, footer key lines), spaced markers, split option lines, inline solutions, compact keys, two-column and single-column
  fallback, in-text numbers, Roman premises, Turkish characters, key alignment,
  footnote override and cancellation, blank page, missing option, missing key.
- Fixture text is made-up placeholder content. Never use real questions or institution names.
