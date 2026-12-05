import { buildLines, groupRows } from './lines';
import type { OptionLabel, RawTextItem } from './types';

/** Item-level heading that starts the answer key section. */
export const KEY_HEADING_RE = /^\s*cevap\s+anahtar[ıiİI]\s*$/i;

/** e.g. "9. Sorunun cevabı C olarak güncellenmiştir" */
const UPDATE_RE = /^(\d{1,3})\s*[.)]\s*soru\S*\s+cevab\S*\s+([A-E])\s+olarak\s+güncellen\S*/i;
/** e.g. "4. soru iptal edilmiştir" */
const CANCEL_RE = /^(\d{1,3})\s*[.)]\s*soru\S*\s+[iİ]ptal\s+ed[iİ]l\S*/i;

const NUMBER_CELL_RE = /^\d{1,3}$/;
const LETTER_CELL_RE = /^[A-E]$/;
const DEFAULT_TOLERANCE = 20;

export interface AnswerKey {
  answers: Map<number, OptionLabel>;
  updated: Map<number, OptionLabel>;
  cancelled: Set<number>;
}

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
      } else if (key.answers.has(number)) {
        warnings.push(`Duplicate answer key entry for question ${number}.`);
      } else {
        key.answers.set(number, nearest.letter.str.trim() as OptionLabel);
      }
    }
    i++; // the letters row is consumed
  }
}

/** Footnotes below the table: answer updates and cancellations. */
function readFootnotes(items: RawTextItem[], key: AnswerKey): void {
  for (const line of buildLines(items)) {
    const update = UPDATE_RE.exec(line);
    if (update) {
      key.updated.set(Number(update[1]), (update[2] ?? '').toUpperCase() as OptionLabel);
      continue;
    }
    const cancel = CANCEL_RE.exec(line);
    if (cancel) key.cancelled.add(Number(cancel[1]));
  }
}

/** `regions` holds the answer-key items of each key page, already filtered. */
export function parseAnswerKey(regions: RawTextItem[][]): { key: AnswerKey; warnings: string[] } {
  const key: AnswerKey = { answers: new Map(), updated: new Map(), cancelled: new Set() };
  const warnings: string[] = [];
  for (const region of regions) {
    readTable(region, key, warnings);
    readFootnotes(region, key);
  }
  return { key, warnings };
}
