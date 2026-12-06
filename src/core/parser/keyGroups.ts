import type { RawTextItem } from './types';

/*
 * Multi-booklet PDFs (A/B/C/D) repeat the question set with an answer key per booklet. Key pages are
 * split into groups, one per key heading, so a later booklet never fills or overwrites group A's answers.
 */

export interface KeyGroup {
  /** Booklet letter named by the key heading, when it could be read. */
  letter: string | null;
  regions: RawTextItem[][];
}

/** Stamps and headings are short; long text is body prose and never names a booklet. */
const MAX_STAMP_CHARS = 60;
const LETTER = '([A-D])';
/** `A Grubu`, `Grup: A`, `Kitapçık A`, `Booklet A`, `Form A`, `Group A` and a trailing `- A` stamp. */
const LETTER_PATTERNS: readonly RegExp[] = [
  new RegExp(String.raw`\b${LETTER}\s+(?:grubu|kitap[cç][ıi]ğ[ıi]|kitap[cç][ıi]k|tipi|type)\b`, 'i'),
  new RegExp(String.raw`\b(?:grup|grubu|kitap[cç][ıi]k|kitap[cç][ıi]ğ[ıi]|booklet|form|group|type|tip)\s*[:\-–]?\s*${LETTER}\b`, 'i'),
  new RegExp(String.raw`\s[-–]\s*${LETTER}\s*$`),
];

export function bookletLetter(text: string): string | null {
  for (const pattern of LETTER_PATTERNS) {
    const match = pattern.exec(text);
    if (match?.[1]) return match[1].toUpperCase();
  }
  return null;
}

/** First booklet letter found in the items of a page (title or stamp), or `null`. */
export function findBookletLetter(items: RawTextItem[]): string | null {
  for (const item of items) {
    const text = item.str.trim();
    const letter = text.length <= MAX_STAMP_CHARS ? bookletLetter(text) : null;
    if (letter) return letter;
  }
  return null;
}

/** Text of the heading plus every item on its line, so a separate `A Grubu` item is still seen. */
export function headingLetter(items: RawTextItem[], heading: RawTextItem): string | null {
  const line = items.filter((item) => Math.abs(item.y - heading.y) <= Math.max(heading.height, 1));
  return findBookletLetter(line);
}

/** Picks the key of the booklet the questions belong to; otherwise the first group with any answers. */
export function chooseKeyGroup<T extends KeyGroup>(groups: T[], questionLetter: string | null, hasAnswers: (g: T) => boolean): T | undefined {
  if (questionLetter) {
    const match = groups.find((group) => group.letter === questionLetter && hasAnswers(group));
    if (match) return match;
  }
  return groups.find(hasAnswers) ?? groups[0];
}
