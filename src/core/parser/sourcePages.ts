/**
 * Which PDF pages one booklet came from. Read-only bookkeeping: it never changes what is parsed.
 *
 * `pageLines` holds each page's body lines in order and the booklet is the `bookletLength` lines from
 * offset `start` (0 for the first one).
 * Pages between its first and last one are included even when empty (an unreadable page is one that needs
 * another look), except pure answer key pages.
 */
export function bookletPageNumbers(
  pageNumbers: number[],
  pageLines: string[][],
  bookletLength: number,
  keyPageNumbers: number[],
  start = 0,
): number[] {
  let offset = 0;
  let first = -1;
  let last = -1;
  pageLines.forEach((lines, i) => {
    if (lines.length > 0 && offset < start + bookletLength && offset + lines.length > start) {
      if (first < 0) first = i;
      last = i;
    }
    offset += lines.length;
  });
  if (first < 0) return [];
  return pageNumbers
    .slice(first, last + 1)
    .filter((number, i) => (pageLines[first + i]?.length ?? 0) > 0 || !keyPageNumbers.includes(number));
}
