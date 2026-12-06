/*
 * Layout of a question stem: numbered premises (`I.`, `II.` ... or `1.`, `2.` ...) that were joined
 * into one paragraph are put on their own lines, and the closing question sentence goes below them.
 *
 * OCR often garbles Roman numerals (`III.` read as `II.`, `IV.` as `V.`, `I` as `l` or `|`), so premise
 * markers are found by shape and position and then renumbered in order.
 */

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const ARABIC = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const MIN_PREMISES = 2;
const MAX_PREMISES = 8;

/** A Roman marker token as OCR may write it: `I.`, `II.`, `Il.`, `|.`, `V.` */
const ROMAN_MARKER_RE = /(?:^|\s)([IVXl|]{1,4})\.(?=\s+[^\sa-zçğıöşü]|$)/g;
const VALID_ROMAN_RE = /^(?:I{1,3}|IV|V|VI{1,3}|IX|X)$/;

/** Closing sentence of a premise list, e.g. "Yukarıdaki ifadelerden hangileri ...?". */
const CLOSING_KEYWORD_RE = /\s(?=(?:Yukar[ıi]da\w*|A[şs]a[ğg][ıi]da\w*|Buna\s+g[öo]re)\b)/;
const SENTENCE_BREAK_RE = /(?<=[.!?])\s+/;

interface Marker {
  start: number;
}

/** Roman markers in reading order; `null` unless the first one is `I` and there are 2..MAX_PREMISES of them. */
function findRomanMarkers(text: string): Marker[] | null {
  const markers: Marker[] = [];
  for (const match of text.matchAll(ROMAN_MARKER_RE)) {
    const token = (match[1] ?? '').replace(/[l|]/g, 'I');
    if (!VALID_ROMAN_RE.test(token)) continue;
    const start = match.index + match[0].length - (match[1] ?? '').length - 1;
    markers.push({ start });
    if (markers.length === 1 && token !== 'I') return null; // a premise list always opens with I
  }
  return markers.length >= MIN_PREMISES && markers.length <= MAX_PREMISES ? markers : null;
}

/** Arabic markers must be exactly 1, 2, 3 ... in order. */
function findArabicMarkers(text: string): Marker[] | null {
  const markers: Marker[] = [];
  let from = 0;
  for (const label of ARABIC) {
    const re = new RegExp(String.raw`(?:^|\s)(${label})\.(?=\s+[^\sa-zçğıöşü]|$)`, 'g');
    re.lastIndex = from;
    const match = re.exec(text);
    if (!match) break;
    const start = match.index + match[0].length - label.length - 1;
    markers.push({ start });
    from = start + label.length + 1;
  }
  return markers.length >= MIN_PREMISES ? markers : null;
}

/** Splits `text` into the premise part and the closing question sentence (empty when there is none). */
function splitClosing(text: string, firstMarker: number): [string, string] {
  const tail = text.slice(firstMarker);
  const keyword = CLOSING_KEYWORD_RE.exec(tail);
  if (keyword && keyword.index > 0) {
    const cut = firstMarker + keyword.index;
    return [text.slice(0, cut), text.slice(cut + 1)];
  }
  const sentences = tail.split(SENTENCE_BREAK_RE);
  const last = sentences[sentences.length - 1] ?? '';
  if (sentences.length > 1 && last.endsWith('?')) {
    const cut = text.length - last.length;
    return [text.slice(0, cut), last];
  }
  return [text, ''];
}

function layout(text: string, find: (value: string) => Marker[] | null, labels: readonly string[]): string | null {
  const first = find(text);
  if (!first) return null;
  const [head, closing] = splitClosing(text, first[0]?.start ?? 0);
  const markers = find(head);
  if (!markers) return null;

  const lines: string[] = [];
  const intro = head.slice(0, markers[0]?.start).trim();
  if (intro) lines.push(intro);
  markers.forEach((marker, i) => {
    const body = head.slice(marker.start, markers[i + 1]?.start ?? head.length).trim();
    const text = body.replace(/^\S+\s*/, ''); // drop the (possibly garbled) marker token
    lines.push(`${labels[i] ?? i + 1}. ${text}`);
  });
  if (closing.trim()) lines.push(closing.trim());
  return lines.join('\n');
}

export function formatStem(stem: string): string {
  const text = stem.replace(/\s+/g, ' ').trim();
  return layout(text, findRomanMarkers, ROMAN) ?? layout(text, findArabicMarkers, ARABIC) ?? text;
}
