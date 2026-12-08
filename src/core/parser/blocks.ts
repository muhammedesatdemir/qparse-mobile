/*
 * A PDF may hold several tests: shuffled booklets (A/B/C/D) or separate unit tests, each restarting at 1.
 * Every block gets its own questions, answer key and source pages.
 */
import { assembleBlock } from './assemble';
import { collectPages } from './collect';
import { PARSER_CONFIG } from './config';
import { parseExam } from './index';
import { findBookletLetter } from './keyGroups';
import type { KeyGroup } from './keyGroups';
import { toLayoutPage } from './layout';
import { splitBooklets } from './segments';
import { bookletPageNumbers } from './sourcePages';
import type { ParsedExam, RawPage } from './types';

interface Segment {
  lines: string[];
  /** Offset of its first line among all body lines. */
  start: number;
  /** Indexes of the pages holding its first line. */
  from: number;
  /** Indexes of every page holding any of its lines. */
  pages: number[];
}

function locate(pageLines: string[][], booklets: string[][]): Segment[] {
  const pageOfLine = pageLines.flatMap((lines, page) => lines.map(() => page));
  let start = 0;
  return booklets.map((lines) => {
    const pages = [...new Set(pageOfLine.slice(start, start + lines.length))];
    const segment = { lines, start, from: pages[0] ?? 0, pages };
    start += lines.length;
    return segment;
  });
}

/**
 * The key of block `index`, or none: a wrong key is worse than a missing one.
 * 1. A key heading naming the same booklet letter.
 * 2. All keys printed after the last block: by order, only when there is exactly one per block.
 * 3. Otherwise the single key printed between this block and the next one.
 */
function keyFor(segments: Segment[], index: number, groups: KeyGroup[], groupAt: number[], letter: string | null): number {
  const byLetter = letter ? groups.findIndex((group) => group.letter === letter) : -1;
  if (byLetter >= 0) return byLetter;

  const owner = (page: number) => segments.reduce((found, segment, i) => (segment.from <= page ? i : found), 0);
  const trailing = groupAt.every((page) => owner(page) === segments.length - 1);
  const owned = groupAt.flatMap((page, i) => (owner(page) === index ? [i] : []));
  const candidate = trailing ? (groups.length === segments.length ? index : -1) : owned.length === 1 ? (owned[0] as number) : -1;
  const named = groups[candidate]?.letter;
  return letter && named && named !== letter ? -1 : candidate;
}

/**
 * Every test block of the document, in reading order. The first one is what `parseExam` returns; a document
 * with a single block gives exactly that and nothing else.
 */
export function parseExamBlocks(pages: RawPage[]): [ParsedExam, ...ParsedExam[]] {
  const first = parseExam(pages);
  const { pageLines, groups, groupPages } = collectPages(pages, true);
  const segments = locate(pageLines, splitBooklets(pageLines));
  if (segments.length < 2 || first.questions.length === 0) return [first];

  const numbers = pages.map((page) => page.pageNumber);
  const groupAt = groupPages.map((group) => numbers.indexOf(group[0] ?? 0));
  // A page holding two blocks is never listed for either: Smart Repair matches questions by number alone.
  const shared = new Set(
    numbers.filter((_, page) => segments.filter((segment) => segment.pages.includes(page)).length > 1),
  );
  const own = (list: number[]) => list.filter((number) => !shared.has(number));

  const rest = segments.slice(1).flatMap((segment, i): ParsedExam[] => {
    const page = pages[segment.from];
    const stamped = page && !shared.has(page.pageNumber);
    const letter = stamped ? findBookletLetter(toLayoutPage(page).blocks.map((block) => block.item)) : null;
    const key = keyFor(segments, i + 1, groups, groupAt, letter);
    const block = assembleBlock(segment.lines, groups[key]);
    if (block.questions.length < PARSER_CONFIG.minBookletQuestions) return [];
    const questionPages = bookletPageNumbers(numbers, pageLines, segment.lines.length, groupPages.flat(), segment.start);
    return [
      {
        title: block.title,
        questions: block.questions,
        metadata: {
          pageCount: pages.length,
          questionCount: block.questions.length,
          hasAnswerKey: block.hasAnswerKey,
          sourcePages: { questions: own(questionPages), answerKey: groupPages[key] ?? [] },
        },
        warnings: block.warnings,
      },
    ];
  });
  if (rest.length === 0) return [first];

  const source = first.metadata.sourcePages;
  const head = source ? { ...first, metadata: { ...first.metadata, sourcePages: { ...source, questions: own(source.questions) } } } : first;
  return [head, ...rest];
}
