import { buildLines, groupRows } from './lines';
import type { OptionLabel, RawTextItem } from './types';

/** Item-level heading that starts the answer key section. */
export const KEY_HEADING_RE = /^\s*cevap\s+anahtar[ıiİI]\s*$/i;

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

/** A numbers row directly above a letters row; match each number to the letter under it. */
function readTable(items: RawTextItem[], key: AnswerKey, warnings: string[]): void {
  const rows = groupRows(items);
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
    readTable(region, key, warnings);
    readCompactEntries(lines, key, warnings);
    readFootnotes(lines, key);
  }
  readCompactEntries(compactLines, key, warnings);
  readFootnotes(compactLines, key);
  return { key, warnings };
}
