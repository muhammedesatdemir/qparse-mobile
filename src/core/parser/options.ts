/*
 * Repairs of option lists that OCR (or a merged column) damaged: fused options, garbled Roman
 * numerals, and page-furniture text stuck to the last option.
 */
import type { OptionLabel, ParsedOption } from './types';

const LABELS: readonly OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];

/**
 * OCR may fuse several options into one line. After the last parsed option, text such as
 * `... C Yakınsama D) Prosumption E) Mashup` hides the options that follow. They are cut out in label order:
 * `X)` (any case) always counts; a bare `X` counts only when the next label's `)` marker follows it.
 */
export function splitEmbeddedOptions(options: ParsedOption[]): ParsedOption[] {
  const result = options.map((option) => ({ ...option }));
  let current: ParsedOption | undefined = result.pop();
  if (!current) return result;

  for (;;) {
    const next = LABELS[result.length + 1];
    if (!next) break;
    const after = LABELS[result.length + 2];
    const explicit: RegExpExecArray | null = new RegExp(String.raw`(?:^|\s)${next}\s?\)\s*`, 'i').exec(current.text);
    const bare: RegExpExecArray | null = after ? new RegExp(String.raw`(?:^|\s)${next}\s+(?=\S.*?\s${after}\s?\))`).exec(current.text) : null;
    const hit: RegExpExecArray | null = explicit && bare ? (explicit.index <= bare.index ? explicit : bare) : (explicit ?? bare);
    if (!hit) break;
    const before = current.text.slice(0, hit.index).trim();
    if (before === '') break; // nothing left for this option: not a fused marker
    result.push({ label: current.label, text: before });
    current = { label: next, text: current.text.slice(hit.index + hit[0].length).trim() };
  }
  result.push(current);
  return result;
}

const BARE_MARKER_RE = /(?:^|\s)([B-E])(\))?(?=\s|$)/g;
/** A piece that cannot be an option of its own: a conjunction, or text ending in a list comma. */
const LIST_PIECE_RE = /^(?:ve|veya|ile|and|or)$|[,;]$/i;

/**
 * Side-by-side short options whose `)` was lost: `55 B 60 65 D 75 E) 82`. Letters in label order are markers
 * when at least three appear, or two of which one kept its `)`. One missing letter is recovered only when the text
 * before the next marker is exactly two numbers (words cannot be told apart). Anything less consistent is left untouched.
 */
export function splitBareOptions(options: ParsedOption[]): ParsedOption[] {
  const last = options[options.length - 1];
  if (!last || options.length >= LABELS.length) return options;

  const markers: { index: number; start: number; end: number; paren: boolean }[] = [];
  for (const match of last.text.matchAll(BARE_MARKER_RE)) {
    const index = LABELS.indexOf(match[1] as OptionLabel);
    if (index <= (markers[markers.length - 1]?.index ?? options.length - 1)) continue;
    markers.push({ index, start: match.index, end: match.index + match[0].length, paren: match[2] !== undefined });
  }
  if (markers.length < 2 || (markers.length < 3 && !markers.some((m) => m.paren))) return options;

  const texts: string[] = [];
  let label = options.length - 1;
  let from = 0;
  for (const marker of [...markers, { index: null, start: last.text.length, end: last.text.length }]) {
    const piece = last.text.slice(from, marker.start).trim();
    const missing = marker.index === null ? 0 : marker.index - label - 1;
    const words = missing === 1 ? piece.split(/\s+/) : [piece];
    if (missing > 1 || words.length !== missing + 1 || words.some((w) => w === '' || LIST_PIECE_RE.test(w))) return options;
    if (missing === 1 && !words.every((w) => /^\d+(?:[.,]\d+)?$/.test(w))) return options;
    texts.push(...words);
    label = marker.index ?? label;
    from = marker.end;
  }
  const recovered = texts.map((text, i): ParsedOption => ({ label: LABELS[options.length - 1 + i] as OptionLabel, text }));
  return [...options.slice(0, -1), ...recovered];
}

/** Only I, V, X (or their OCR look-alikes `l`, `|`, `1`), commas, dashes, spaces and "ve"/"and". */
const ROMAN_LIST_RE = /^[IVXl|1\s,\-–]+(?:\s+(?:ve|and)\s+[IVXl|1\s,\-–]+)?$/;

/**
 * An option that is just a list of Roman numerals (`I, II ve IV`, `I-II-V`) keeps its shape; only look-alike
 * characters are repaired: `l`, `|` and `1` become `I`. Other options are left alone.
 */
export function repairRomanOption(text: string): string {
  if (!ROMAN_LIST_RE.test(text) || !/[Il|]/.test(text)) return text;
  return text.replace(/[l|1]/g, 'I');
}

const TRAILING_LETTER_RE = /^(.*\S)\s+[A-E]$/;
const YEAR_RANGE_RE = /\b20\d\d\s*[-–]\s*20\d\d\b/;
const TERM_WORDS = String.raw`(?:G[ÜUüu]Z|BAHAR|YAZ|YARIYIL|D[ÖOöo]NEM[İIiı]?|OKULU|ARA|SONU|F[İIiı]NAL|V[İIiı]ZE|B[ÜUüu]T[ÜUüu]NLEME|MAZERET|SINAVI?)`;
const BOOKLET_TAIL = String.raw`(?:\s*[-–]\s*[A-D])?`;
/**
 * A running term stamp glued to the end of the last option: a year range (`2025-2026 GÜZ ARA -A`), or a
 * single year followed by term words and an optional booklet letter (`2026 YAZ OKULU -A`, `2026 DÖNEM SONU`).
 */
const TERM_STAMP_RES: readonly RegExp[] = [
  /\s+20\d\d\s*[-–]\s*20\d\d(?:\s+\S+){0,4}$/,
  new RegExp(String.raw`\s+20\d\d(?:\s+${TERM_WORDS}\.?){1,4}${BOOKLET_TAIL}$`, 'i'),
];
/** A year followed by a term word, e.g. in a sibling option: then such text is a genuine answer shape. */
const YEAR_TERM_RE = new RegExp(String.raw`\b20\d\d\s+${TERM_WORDS}\b`, 'i');

/**
 * Cleans residue from the last option only, and only when no sibling shows the same shape, so genuine
 * answers survive: a lone trailing letter (`Vitamin A` stays when other options also end in a letter), and a
 * year-range stamp (kept when another option contains a year range too).
 */
export function cleanOptionNoise(options: ParsedOption[]): ParsedOption[] {
  if (options.length < 3) return options;
  const last = options[options.length - 1];
  if (!last) return options;
  const others = options.slice(0, -1);

  let text = last.text;
  if (!others.some((o) => YEAR_RANGE_RE.test(o.text) || YEAR_TERM_RE.test(o.text))) {
    for (const stamp of TERM_STAMP_RES) text = text.replace(stamp, '').trim();
  }
  const stripped = TRAILING_LETTER_RE.exec(text);
  if (stripped && !others.some((o) => TRAILING_LETTER_RE.test(o.text))) text = stripped[1] ?? text;
  text = text.replace(/\s*[-–]\s*$/, '');
  if (text === last.text) return options;
  return [...others, { label: last.label, text }];
}

/** Full repair pipeline for one question's options. */
export function finalizeOptions(options: ParsedOption[]): ParsedOption[] {
  const split = splitBareOptions(splitEmbeddedOptions(options)).map((option) => ({ label: option.label, text: repairRomanOption(option.text.trim()) }));
  return cleanOptionNoise(split);
}
