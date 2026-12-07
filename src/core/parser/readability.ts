/*
 * How much of a text looks like Turkish or English. A broken `ToUnicode` map shifts glyph codes, which shows
 * as foreign letters, symbols inside words, unmatched brackets and impossible vowel/consonant structure.
 */
import { PARSER_CONFIG } from './config';

const LETTER_RE = /\p{L}/gu;
const NATIVE_LETTERS_RE = /^[A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû]+$/;
const VOWEL_RE = /[AEIİOÖUÜÂÎÛaeıioöuüâîû]/g;
const CONSONANT_RUN_RE = /[^AEIİOÖUÜÂÎÛaeıioöuüâîû]+/g;
/** Anything but the listed marks between two letters of one token is unexpected. */
const SYMBOL_IN_WORD_RE = /\p{L}[^\p{L}\p{M}\p{N}'’‘\-‐–—./:;()&+=*?!"“”…%]+\p{L}/u;
const STRAY_MARK_RE = /\p{L}[_^~|\\]|[_^~|\\]\p{L}/u;
const ADDRESS_RE = /@|:\/\/|www\.|\.(?:com|org|net|edu|gov)\b/i;
/** Option and list markers (`A)`, `(a)`) are not unmatched brackets. */
const MARKER_RE = /^\(?[A-Za-z]\)/;

function hasUnmatchedBracket(token: string): boolean {
  if (MARKER_RE.test(token)) return false;
  return /^[)\]}]\p{L}/u.test(token) || /\p{L}[[{]\p{L}/u.test(token);
}

function hasOddStructure(letters: string): boolean {
  const { minVowellessLetters, maxConsonantRun, minVowelShare, minShareLetters } = PARSER_CONFIG.quality;
  const vowels = letters.match(VOWEL_RE)?.length ?? 0;
  if (vowels === 0) return letters.length >= minVowellessLetters;
  if (letters.length >= minShareLetters && vowels / letters.length < minVowelShare) return true;
  return (letters.match(CONSONANT_RUN_RE) ?? []).some((run) => run.length > maxConsonantRun);
}

export interface Readability {
  letters: number;
  /** Letters that belong to suspicious tokens. */
  suspicious: number;
}

export function measureText(text: string): Readability {
  const result = { letters: 0, suspicious: 0 };
  for (const token of text.normalize('NFC').split(/\s+/)) {
    const letters = (token.match(LETTER_RE) ?? []).join('');
    if (letters === '') continue;
    result.letters += letters.length;
    if (ADDRESS_RE.test(token)) continue;
    // Formulas and codes carry digits and symbols, so only their letter structure counts against them.
    const odd = /\p{N}/u.test(token)
      ? letters.length >= PARSER_CONFIG.quality.minVowellessLetters && hasOddStructure(letters)
      : (letters.length >= 3 && !NATIVE_LETTERS_RE.test(letters)) ||
        SYMBOL_IN_WORD_RE.test(token) ||
        STRAY_MARK_RE.test(token) ||
        hasUnmatchedBracket(token) ||
        hasOddStructure(letters);
    if (odd) result.suspicious += letters.length;
  }
  return result;
}
