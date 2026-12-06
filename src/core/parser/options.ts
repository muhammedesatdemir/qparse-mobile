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
/** A running term stamp such as "2025-2026 GÜZ ARA -A" glued to the end of the last option. */
const TERM_STAMP_RE = /\s+20\d\d\s*[-–]\s*20\d\d(?:\s+\S+){0,4}$/;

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
  if (!others.some((o) => YEAR_RANGE_RE.test(o.text))) text = text.replace(TERM_STAMP_RE, '').trim();
  const stripped = TRAILING_LETTER_RE.exec(text);
  if (stripped && !others.some((o) => TRAILING_LETTER_RE.test(o.text))) text = stripped[1] ?? text;
  text = text.replace(/\s*[-–]\s*$/, '');
  if (text === last.text) return options;
  return [...others, { label: last.label, text }];
}

/** Full repair pipeline for one question's options. */
export function finalizeOptions(options: ParsedOption[]): ParsedOption[] {
  const split = splitEmbeddedOptions(options).map((option) => ({ label: option.label, text: repairRomanOption(option.text.trim()) }));
  return cleanOptionNoise(split);
}
