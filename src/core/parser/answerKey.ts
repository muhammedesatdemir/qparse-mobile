import { buildLines, groupRows } from './lines';
import type { OptionLabel, RawTextItem } from './types';

/** Item-level heading that starts the answer key section (Turkish or English). */
export const KEY_HEADING_RE =
  /^[\s:()|.–-]*(?:[A-D]\s+(?:grubu|k[iİ]tap[cçÇ][ıiİI][ğĞ][ıiİI]|k[iİ]tap[cçÇ][ıiİI]k)\s+)?(?:cevap\s+anahtar[ıiİI]|answer\s+key)[\s:()|.–-]*$/i;

/** e.g. "9. Sorunun cevabı C olarak güncellenmiştir" */
const UPDATE_RE = /^(\d{1,3})\s*[.)]\s*soru\S*\s+cevab\S*\s+([A-E])\s+olarak\s+güncellen\S*/i;
/** e.g. "4. soru iptal edilmiştir" */
const CANCEL_RE = /^(\d{1,3})\s*[.)]\s*soru\S*\s+[iİ]ptal\s+ed[iİ]l\S*/i;

/** Compact inline key entry: `12-C-(100012)`. The number may be split from the letter by a line break. */
const COMPACT_ENTRY = /(\d{1,3})\s*-\s*([A-E])\s*-\s*\(\d+\)/g;
const COMPACT_HEADER_RE = /s[ıiİI]ra\s*-\s*cevap/i;
const COMPACT_ENTRY_START_RE = /\d{1,3}\s*-\s*[A-E]\s*-\s*\(\d+\)/;

const NUMBER_CELL_RE = /^\d{1,3}$/;
const LETTER_CELL_RE = /^[A-E]$/;
const DEFAULT_TOLERANCE = 20;
/** One OCR item holding a whole cell pair: `1 D`, `1-D`, `1.D`. */
const PAIR_CELL_RE = /^(\d{1,3})\s*[-.:]?\s*([A-E])$/;
/** Proximity matching: a letter may sit this many cell heights sideways / downwards from its number. */
const PROXIMITY_X_HEIGHTS = 3;
const PROXIMITY_Y_HEIGHTS = 6;
/** Second, looser pass for numbers still open: only a letter whose nearest number is this one qualifies. */
const RELAXED_X_HEIGHTS = 5;
const RELAXED_Y_HEIGHTS = 12;
/** A glued letter block (`BE`) claims the numbers whose centers fall under it, give or take this many heights. */
const GLUE_SLACK_HEIGHTS = 2;
/** A page is a key grid when pure number/letter cells make up this share of its items. */
const GRID_MIN_CELLS = 8;
const GRID_MIN_SHARE = 0.7;
/** Row pairing: minimum cells per row, and share of number tokens that must follow one counting sequence. */
const ROW_MIN_CELLS = 3;
const ROW_AGREE_SHARE = 0.7;
/** A letter right of its number on the same row: at most this many heights away, within this share of a height vertically. */
const SIDE_X_HEIGHTS = 6;
const SIDE_Y_SHARE = 0.7;
/** OCR may glue neighbouring cells into one item, separated by spaces, `|` or commas. */
const CELL_SEPARATORS = /[\s|,;]+/;

export interface AnswerKey {
  answers: Map<number, OptionLabel>;
  updated: Map<number, OptionLabel>;
  cancelled: Set<number>;
}

export const emptyAnswerKey = (): AnswerKey => ({ answers: new Map(), updated: new Map(), cancelled: new Set() });

const centerX = (item: RawTextItem): number => item.x + item.width / 2;
const allMatch = (row: RawTextItem[], re: RegExp): boolean => row.every((item) => re.test(item.str.trim()));

/** Half the smallest distance between neighboring number cells. */
function cellTolerance(numbers: RawTextItem[]): number {
  const centers = numbers.map(centerX).sort((a, b) => a - b);
  let pitch = Number.POSITIVE_INFINITY;
  for (let i = 1; i < centers.length; i++) {
    pitch = Math.min(pitch, (centers[i] ?? 0) - (centers[i - 1] ?? 0));
  }
  return Number.isFinite(pitch) ? pitch / 2 : DEFAULT_TOLERANCE;
}

function setAnswer(key: AnswerKey, number: number, letter: string, warnings: string[]): void {
  if (key.answers.has(number)) {
    warnings.push(`Duplicate answer key entry for question ${number}.`);
  } else {
    key.answers.set(number, letter as OptionLabel);
  }
}

/**
 * Splits an OCR item that holds several key cells (`BCDEA`, `B|C|D`, `1 2 3`) into one item per
 * cell, spread evenly over the original width. Items that are not purely numbers or purely letters stay as they are.
 */
function explodeCell(item: RawTextItem): RawTextItem[] {
  const text = item.str.trim();
  const tokens = /^[A-E]{2,}$/.test(text) ? [...text] : text.split(CELL_SEPARATORS).filter((token) => token !== '');
  const uniform = tokens.every((t) => LETTER_CELL_RE.test(t)) || tokens.every((t) => NUMBER_CELL_RE.test(t));
  if (tokens.length < 2 || !uniform) return [item];
  const width = item.width / tokens.length;
  return tokens.map((token, i) => ({ ...item, str: token, x: item.x + i * width, width }));
}

/** A numbers row directly above a letters row; match each number to the letter under it. */
function readTable(items: RawTextItem[], key: AnswerKey, warnings: string[]): void {
  const rows = groupRows(items.flatMap(explodeCell));
  for (let i = 0; i < rows.length - 1; i++) {
    const numbers = rows[i];
    const letters = rows[i + 1];
    if (!numbers || !letters || !allMatch(numbers, NUMBER_CELL_RE) || !allMatch(letters, LETTER_CELL_RE)) {
      continue;
    }
    const tolerance = cellTolerance(numbers);
    for (const cell of numbers) {
      const number = Number(cell.str.trim());
      const nearest = letters
        .map((letter) => ({ letter, distance: Math.abs(centerX(letter) - centerX(cell)) }))
        .sort((a, b) => a.distance - b.distance)[0];

      if (!nearest || nearest.distance > tolerance) {
        warnings.push(`No answer found under question ${number} in the answer key.`);
      } else {
        setAnswer(key, number, nearest.letter.str.trim(), warnings);
      }
    }
    i++; // the letters row is consumed
  }
}

/**
 * Reads the grid of number and letter cells of one key region. Position-based matching goes first because it
 * survives OCR row drift; the row-based table reader then only fills numbers that are still open.
 */
function readCells(region: RawTextItem[], key: AnswerKey, warnings: string[]): void {
  readPairCells(region, key);
  readRowsByIndex(region, key);
  readByProximity(region, key);

  const table = emptyAnswerKey();
  const tableWarnings: string[] = [];
  readTable(region, table, tableWarnings);
  for (const [number, letter] of table.answers) {
    if (!key.answers.has(number)) key.answers.set(number, letter);
  }
  // "No answer found under question N" is moot once position matching found one.
  warnings.push(
    ...tableWarnings.filter((warning) => {
      const missing = /^No answer found under question (\d+)/.exec(warning);
      return !missing || !key.answers.has(Number(missing[1]));
    }),
  );
}

/** Tokens of one OCR item: `1 2 3`, `B|C|D` and glued `BCD` all split into their cells. */
function cellTokens(item: RawTextItem): string[] {
  const text = item.str.trim();
  // `Cc` / `cC`: one letter read twice in different case. Same-case pairs (`BB`) may be two real cells, so they stay.
  const doubled = /^([A-Ea-e])([A-Ea-e])$/.exec(text);
  if (doubled && doubled[1] !== doubled[2] && doubled[1]?.toUpperCase() === doubled[2]?.toUpperCase()) return [(doubled[1] as string).toUpperCase()];
  if (/^[A-Ea-e]{2,}$/.test(text)) return [...text];
  return text.split(CELL_SEPARATORS).filter((token) => token !== '');
}

/**
 * OCR may fuse two neighbouring number cells into one token (`1920`). A digit-only token of 3 to 6 digits is
 * split in two only when the halves are `previous + 1` and `previous + 2`, so a lone year (`2025`) stays whole.
 */
function splitFusedNumbers(tokens: string[]): string[] {
  const out: string[] = [];
  let previous: number | null = null;
  for (const token of tokens) {
    if (/^\d{3,6}$/.test(token) && previous !== null) {
      const at = [...Array(token.length - 1).keys()]
        .map((k) => k + 1)
        .find((k) => Number(token.slice(0, k)) === (previous as number) + 1 && Number(token.slice(k)) === (previous as number) + 2 && token[k] !== '0');
      if (at !== undefined) {
        out.push(token.slice(0, at), token.slice(at));
        previous = Number(token.slice(at));
        continue;
      }
    }
    out.push(token);
    previous = NUMBER_CELL_RE.test(token) ? Number(token) : null;
  }
  return out;
}

/** Question numbers for a row of number tokens; garbled tokens (`1O`, `l2`) are repaired from the sequence. */
function rowNumbers(tokens: string[]): number[] | null {
  const parsed = tokens.map((token) => (NUMBER_CELL_RE.test(token) ? Number(token) : null));
  if (parsed.every((n) => n !== null)) return parsed as number[];
  const anchor = parsed.findIndex((n) => n !== null);
  if (anchor < 0) return null;
  const start = (parsed[anchor] as number) - anchor;
  const agreeing = parsed.filter((n, i) => n === start + i).length;
  return agreeing / tokens.length >= ROW_AGREE_SHARE && start >= 1 ? tokens.map((_, i) => start + i) : null;
}

/**
 * A row of numbers directly above a row of letters with the same count: pair them by position in the row.
 * Needs no x alignment, so it survives cells that OCR spread unevenly or merged into one item.
 */
function readRowsByIndex(items: RawTextItem[], key: AnswerKey): void {
  const rows = groupRows(items).map((row) => splitFusedNumbers(row.flatMap(cellTokens)));
  for (let i = 0; i < rows.length - 1; i++) {
    const top = rows[i] ?? [];
    const bottom = rows[i + 1] ?? [];
    if (top.length < ROW_MIN_CELLS || top.length !== bottom.length) continue;
    if (!bottom.every((token) => /^[A-Ea-e]$/.test(token))) continue;
    const numbers = rowNumbers(top);
    if (!numbers) continue;
    numbers.forEach((n, k) => {
      if (!key.answers.has(n)) key.answers.set(n, (bottom[k] ?? '').toUpperCase() as OptionLabel);
    });
    i++; // the letters row is consumed
  }
}

/**
 * Splits a glued letter block (`BE`, `C|E`) so each letter lands under the number it belongs to: when exactly as many
 * numbers sit under the block as it has letters, the letters take those numbers' x positions in order.
 * Otherwise the block is spread evenly over its own width.
 */
function explodeLetters(item: RawTextItem, numbers: RawTextItem[]): RawTextItem[] {
  const spread = explodeCell(item);
  if (spread.length < 2 || !spread.every((cell) => LETTER_CELL_RE.test(cell.str.trim()))) return spread;
  const slack = Math.max(item.height, 1) * GLUE_SLACK_HEIGHTS;
  const under = numbers
    .filter((n) => centerX(n) >= item.x - slack && centerX(n) <= item.x + item.width + slack)
    .filter((n) => n.y > item.y && n.y - item.y <= Math.max(n.height, 1) * RELAXED_Y_HEIGHTS)
    .sort((a, b) => centerX(a) - centerX(b));
  if (under.length !== spread.length) return spread;
  return spread.map((cell, i) => {
    const target = under[i] as RawTextItem;
    return { ...cell, x: centerX(target) - cell.width / 2 };
  });
}

interface Pass {
  xHeights: number;
  yHeights: number;
  /** Relaxed pass: a letter may only take the number nearest to it. */
  nearestOnly: boolean;
}

const PASSES: Pass[] = [
  { xHeights: PROXIMITY_X_HEIGHTS, yHeights: PROXIMITY_Y_HEIGHTS, nearestOnly: false },
  { xHeights: RELAXED_X_HEIGHTS, yHeights: RELAXED_Y_HEIGHTS, nearestOnly: true },
];

/**
 * Layout-independent matching for OCR tables whose rows drift or interleave: every number takes the
 * nearest unused letter below it (by x alignment first, then distance). Only fills numbers still without an answer.
 * A strict pass runs first; a looser pass then picks up the leftovers.
 */
function readByProximity(items: RawTextItem[], key: AnswerKey): void {
  const numbers = items.flatMap(explodeCell).filter((cell) => NUMBER_CELL_RE.test(cell.str.trim()));
  const letters = items
    .flatMap((item) => explodeLetters(item, numbers))
    .filter((cell) => LETTER_CELL_RE.test(cell.str.trim()));
  const usedLetters = new Set<RawTextItem>();

  for (const pass of PASSES) {
    const candidates: { number: RawTextItem; letter: RawTextItem; cost: number }[] = [];
    for (const number of numbers) {
      const maxDx = Math.max(number.height, 1) * pass.xHeights;
      const maxDy = Math.max(number.height, 1) * pass.yHeights;
      for (const letter of letters) {
        const dx = Math.abs(centerX(letter) - centerX(number));
        const dy = number.y - letter.y; // letters sit below their number (smaller y)
        const right = centerX(letter) - centerX(number);
        const sideBySide = !pass.nearestOnly && right > 0 && right <= Math.max(number.height, 1) * SIDE_X_HEIGHTS && Math.abs(dy) <= Math.max(number.height, 1) * SIDE_Y_SHARE;
        if (sideBySide) {
          candidates.push({ number, letter, cost: right });
          continue;
        }
        if (dx > maxDx || dy <= 0 || dy > maxDy) continue;
        if (pass.nearestOnly && numbers.some((other) => other !== number && other.y > letter.y && Math.abs(centerX(letter) - centerX(other)) < dx)) {
          continue;
        }
        candidates.push({ number, letter, cost: dx * 2 + dy });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);

    const usedNumbers = new Set<RawTextItem>();
    for (const { number, letter } of candidates) {
      const n = Number(number.str.trim());
      if (usedLetters.has(letter) || usedNumbers.has(number) || key.answers.has(n)) continue;
      usedLetters.add(letter);
      usedNumbers.add(number);
      key.answers.set(n, letter.str.trim() as OptionLabel);
    }
  }
}

/** Items such as `1 D` that carry a number and its letter together. */
function readPairCells(items: RawTextItem[], key: AnswerKey): void {
  for (const item of items) {
    const match = PAIR_CELL_RE.exec(item.str.trim());
    if (match && !key.answers.has(Number(match[1]))) key.answers.set(Number(match[1]), match[2] as OptionLabel);
  }
}

/** True when a page is mostly a grid of bare question numbers and answer letters (an answer key without a heading). */
export function looksLikeKeyGrid(items: RawTextItem[]): boolean {
  const cells = items.flatMap(explodeCell);
  const isCell = (cell: RawTextItem): boolean => NUMBER_CELL_RE.test(cell.str.trim()) || LETTER_CELL_RE.test(cell.str.trim());
  const numbers = cells.filter((cell) => NUMBER_CELL_RE.test(cell.str.trim())).length;
  const letters = cells.filter((cell) => LETTER_CELL_RE.test(cell.str.trim())).length;
  const share = items.length === 0 ? 0 : cells.filter(isCell).length / cells.length;
  return numbers >= GRID_MIN_CELLS && letters >= GRID_MIN_CELLS && share >= GRID_MIN_SHARE;
}

/** Compact inline entries such as `1-A-(100001) 2-B-(100002)`, even when wrapped across lines. */
function readCompactEntries(lines: string[], key: AnswerKey, warnings: string[]): void {
  for (const match of lines.join(' ').matchAll(COMPACT_ENTRY)) {
    setAnswer(key, Number(match[1]), match[2] ?? '', warnings);
  }
}

/** Footnotes below the key: answer updates and cancellations. */
function readFootnotes(lines: string[], key: AnswerKey): void {
  for (const line of lines) {
    const update = UPDATE_RE.exec(line);
    if (update) {
      key.updated.set(Number(update[1]), (update[2] ?? '').toUpperCase() as OptionLabel);
      continue;
    }
    const cancel = CANCEL_RE.exec(line);
    if (cancel) key.cancelled.add(Number(cancel[1]));
  }
}

/**
 * Index of the first body line that belongs to a compact inline answer key, or -1.
 * Everything from there on is key text, never question text.
 */
export function findCompactKeyStart(lines: string[]): number {
  return lines.findIndex((line, i) => {
    if (COMPACT_HEADER_RE.test(line) || COMPACT_ENTRY_START_RE.test(line)) return true;
    return /^\d{1,3}\s*-$/.test(line) && /^[A-E]\s*-\s*\(\d+\)/.test(lines[i + 1] ?? '');
  });
}

/**
 * `regions` holds the answer-key items of each key page (table layout, already filtered).
 * `compactLines` holds body lines from a compact inline key, if any.
 */
export function parseAnswerKey(
  regions: RawTextItem[][],
  compactLines: string[] = [],
): { key: AnswerKey; warnings: string[] } {
  const key = emptyAnswerKey();
  const warnings: string[] = [];
  for (const region of regions) {
    const lines = buildLines(region);
    readCells(region, key, warnings);
    readCompactEntries(lines, key, warnings);
    readFootnotes(lines, key);
  }
  readCompactEntries(compactLines, key, warnings);
  readFootnotes(compactLines, key);
  return { key, warnings };
}
