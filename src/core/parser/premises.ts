/*
 * Layout of a question stem: numbered premises (`I.`, `II.` ... or `1.`, `2.` ...) that were joined
 * into one paragraph are put on their own lines, and the closing question sentence goes below them.
 * Also removes a stray option-letter left behind by OCR.
 */
import type { ParsedOption } from './types';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const ARABIC = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const MIN_PREMISES = 2;

/** Closing sentence of a premise list, e.g. "Yukarıdaki ifadelerden hangileri ...?". */
const CLOSING_KEYWORD_RE = /\s(?=(?:Yukar[ıi]da\w*|A[şs]a[ğg][ıi]da\w*|Buna\s+g[öo]re)\b)/;
const SENTENCE_BREAK_RE = /(?<=[.!?])\s+/;

/** Start index of each consecutive marker (`I.`, `II.`, ...), or null if fewer than two are found. */
function findMarkers(text: string, labels: readonly string[]): number[] | null {
  const starts: number[] = [];
  let from = 0;
  for (const label of labels) {
    const re = new RegExp(`(?:^|\\s)(${label})\\.(?=\\s|$)`, 'g');
    re.lastIndex = from;
    const match = re.exec(text);
    if (!match) break;
    const start = match.index + match[0].length - label.length - 1;
    starts.push(start);
    from = start + label.length + 1;
  }
  return starts.length >= MIN_PREMISES ? starts : null;
}

/** Splits the last premise into the premise itself and a trailing question sentence. */
function splitClosing(last: string): string[] {
  const keyword = CLOSING_KEYWORD_RE.exec(last);
  if (keyword && keyword.index > 0) return [last.slice(0, keyword.index), last.slice(keyword.index + 1)];
  const sentences = last.split(SENTENCE_BREAK_RE);
  const tail = sentences[sentences.length - 1] ?? '';
  if (sentences.length > 1 && tail.endsWith('?')) return [sentences.slice(0, -1).join(' '), tail];
  return [last];
}

export function formatStem(stem: string): string {
  const text = stem.replace(/\s+/g, ' ').trim();
  for (const labels of [ROMAN, ARABIC]) {
    const starts = findMarkers(text, labels);
    if (!starts) continue;
    const lines: string[] = [];
    const intro = text.slice(0, starts[0]).trim();
    if (intro) lines.push(intro);
    starts.forEach((start, i) => {
      const piece = text.slice(start, starts[i + 1] ?? text.length).trim();
      if (i < starts.length - 1) lines.push(piece);
      else lines.push(...splitClosing(piece).map((part) => part.trim()));
    });
    return lines.join('\n');
  }
  return text;
}

const TRAILING_LETTER_RE = /^(.*\S)\s+[A-E]$/;

/**
 * Drops a lone trailing letter (OCR residue of a neighbouring option marker) from the last option,
 * but only when no other option ends in a lone letter, so "Vitamin A" style answers survive.
 */
export function cleanOptionNoise(options: ParsedOption[]): ParsedOption[] {
  if (options.length < 3) return options;
  const last = options[options.length - 1];
  if (!last) return options;
  const stripped = TRAILING_LETTER_RE.exec(last.text);
  const othersEndInLetter = options.slice(0, -1).some((o) => TRAILING_LETTER_RE.test(o.text));
  if (!stripped || othersEndInLetter) return options;
  return [...options.slice(0, -1), { label: last.label, text: stripped[1] ?? last.text }];
}
