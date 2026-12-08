import { KEY_HEADING_RE, findCompactKeyStart, looksLikeKeyGrid, parseAnswerKey } from './answerKey';
import type { AnswerKey } from './answerKey';
import { chooseKeyGroup, findBookletLetter, headingLetter } from './keyGroups';
import type { KeyGroup } from './keyGroups';
import { bodyPages } from './body';
import { splitColumns } from './columns';
import { toLayoutPage } from './layout';
import { buildLines } from './lines';
import { parseQuestions } from './questionParser';
import { splitBooklets } from './segments';
import { bookletPageNumbers } from './sourcePages';
import type { ParsedExam, ParsedQuestion, RawPage, RawTextItem } from './types';

export * from './types';
export { mergeOcr } from './ocrMerge';
export { findTextDefects } from './quality';
export { hasReadingDamage } from './confidence';
export type { PageDefects } from './quality';

/**
 * Answer priority: footnote update > key table > inline "Doğru cevap" line.
 * Cancelled questions have no answer.
 */
function applyKey(question: ParsedQuestion, key: AnswerKey): ParsedQuestion {
  const { number, options } = question;
  if (key.cancelled.has(number)) {
    return { ...question, correctOption: null, isCancelled: true };
  }

  const updated = key.updated.get(number);
  const fromKey = key.answers.get(number);
  const answer = updated ?? fromKey ?? question.correctOption;
  const warnings = [...question.warnings];
  if (!answer) {
    warnings.push(`Question ${number} has no answer key entry.`);
  } else if (!options.some((option) => option.label === answer)) {
    warnings.push(`Question ${number}: correct option ${answer} is not among the parsed options.`);
  }
  if (!updated && fromKey && question.correctOption && fromKey !== question.correctOption) {
    warnings.push(`Question ${number}: inline answer ${question.correctOption} differs from answer key ${fromKey}.`);
  }
  return { ...question, correctOption: answer ?? null, isUpdated: updated !== undefined, warnings };
}

/** A page of questions (many `A)`-style options) rather than a key table. */
function isQuestionPage(items: RawTextItem[]): boolean {
  return items.filter((item) => /^[A-E]\s*\)/.test(item.str.trim())).length >= 4;
}

/** Never throws on bad layout; problems are reported through `warnings`. */
export function parseExam(pages: RawPage[]): ParsedExam {
  const warnings: string[] = [];
  const pageLines: string[][] = [];
  const groups: KeyGroup[] = [];
  /** PDF page numbers that fed each key group (same order as `groups`). */
  const groupPages: number[][] = [];
  let inKeySection = false;
  let skippingBooklet = false;
  let questionLetter: string | null = null;

  // The booklet stamp is often a running header, so it is read before running text is removed.
  const first = pages[0];
  if (first) questionLetter = findBookletLetter(toLayoutPage(first).blocks.map((block) => block.item));

  for (const page of bodyPages(pages)) {
    const items = page.blocks.map((block) => block.item);
    let body = items;

    const heading = items.find((item) => KEY_HEADING_RE.test(item.str));
    if (inKeySection && !heading) {
      // Later booklets bring their own question pages; they belong to neither body nor key.
      body = [];
      if (isQuestionPage(items)) skippingBooklet = true;
      if (!skippingBooklet) {
        groups[groups.length - 1]?.regions.push(items);
        groupPages[groups.length - 1]?.push(page.pageNumber);
      }
    } else if (heading) {
      // Every key heading opens a new group, so booklet B's key can never overwrite booklet A's.
      // Text above the heading is body only if it still holds questions; a key page's own title is not.
      const above = items.filter((item) => item.y > heading.y);
      body = !inKeySection && above.some((item) => /^(?:[A-E]\s*\)|\d{1,3}\s*[.)])/.test(item.str.trim())) ? above : [];
      skippingBooklet = false;
      inKeySection = true;
      groups.push({ letter: headingLetter(items, heading), regions: [items.filter((item) => item.y <= heading.y)] });
      groupPages.push([page.pageNumber]);
    } else if (looksLikeKeyGrid(items)) {
      // OCR may miss the heading; a page that is mostly bare numbers and letters is still the key.
      inKeySection = true;
      body = [];
      groups.push({ letter: null, regions: [items] });
      groupPages.push([page.pageNumber]);
    }
    pageLines.push(splitColumns(body, page.width, page.height).flatMap(buildLines));
  }

  const booklets = splitBooklets(pageLines);
  const bodyLines = booklets[0] ?? [];
  if (booklets.length > 1 || skippingBooklet) warnings.push('Only the first booklet was imported.');

  // A compact inline key (`1-A-(100001) ...`) may follow the last question without a heading.
  const compactStart = findCompactKeyStart(bodyLines);
  const questionLines = compactStart >= 0 ? bodyLines.slice(0, compactStart) : bodyLines;
  const compactLines = compactStart >= 0 ? bodyLines.slice(compactStart) : [];

  const { questions: parsed, preamble, warnings: numberWarnings } = parseQuestions(questionLines);
  warnings.push(...numberWarnings);
  if (parsed.length === 0) warnings.push('No questions were found.');

  let questions = parsed;
  let answerKeyPages: number[] = [];
  const hasKeySource = groups.length > 0 || compactLines.length > 0;
  if (hasKeySource) {
    const parsedGroups = groups.map((group) => ({ group, result: parseAnswerKey(group.regions, []) }));
    const chosen = chooseKeyGroup(
      parsedGroups.map((entry) => ({ ...entry, letter: entry.group.letter, regions: entry.group.regions })),
      questionLetter,
      (entry) => entry.result.key.answers.size > 0,
    );
    const { key, warnings: keyWarnings } = chosen && compactLines.length === 0 ? chosen.result : parseAnswerKey(chosen?.group.regions ?? [], compactLines);
    warnings.push(...keyWarnings);
    answerKeyPages = chosen ? (groupPages[groups.indexOf(chosen.group)] ?? []) : [];
    questions = parsed.map((question) => applyKey(question, key));

    const known = new Set(parsed.map((question) => question.number));
    const referenced = [...key.answers.keys(), ...key.updated.keys(), ...key.cancelled];
    for (const number of new Set(referenced)) {
      if (!known.has(number)) warnings.push(`Answer key refers to question ${number}, which was not parsed.`);
    }
  }

  const hasAnswerKey = questions.some((question) => question.correctOption !== null);
  if (!hasAnswerKey) {
    warnings.push(
      hasKeySource
        ? 'Answer key found, but no answers could be read.'
        : 'Answer key not found; correct options are unknown.',
    );
  }

  return {
    title: preamble[0] ?? null,
    questions,
    metadata: {
      pageCount: pages.length,
      questionCount: questions.length,
      hasAnswerKey,
      sourcePages: {
        questions: bookletPageNumbers(pages.map((page) => page.pageNumber), pageLines, bodyLines.length, groupPages.flat()),
        answerKey: answerKeyPages,
      },
    },
    warnings,
  };
}
