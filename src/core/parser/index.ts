import { parseAnswerKey } from './answerKey';
import { assembleBlock } from './assemble';
import { chooseKeyGroup, findBookletLetter } from './keyGroups';
import { collectPages } from './collect';
import { toLayoutPage } from './layout';
import { splitBooklets } from './segments';
import { bookletPageNumbers } from './sourcePages';
import type { ParsedExam, RawPage } from './types';

export * from './types';
export { parseExamBlocks } from './blocks';
export { mergeOcr } from './ocrMerge';
export { findTextDefects } from './quality';
export { hasReadingDamage, isLowConfidence } from './confidence';
export type { PageDefects } from './quality';

/**
 * Reads the first booklet of the document (see `parseExamBlocks` for the others).
 * Never throws on bad layout; problems are reported through `warnings`.
 */
export function parseExam(pages: RawPage[]): ParsedExam {
  // The booklet stamp is often a running header, so it is read before running text is removed.
  const first = pages[0];
  const questionLetter = first ? findBookletLetter(toLayoutPage(first).blocks.map((block) => block.item)) : null;

  const { pageLines, groups, groupPages, skippedLater } = collectPages(pages, false);
  const booklets = splitBooklets(pageLines);
  const bodyLines = booklets[0] ?? [];

  const parsedGroups = groups.map((group) => ({ group, letter: group.letter, regions: group.regions }));
  const chosen = chooseKeyGroup(parsedGroups, questionLetter, (entry) => parseAnswerKey(entry.regions).key.answers.size > 0);
  const block = assembleBlock(bodyLines, chosen?.group);
  const warnings = booklets.length > 1 || skippedLater ? ['Only the first booklet was imported.', ...block.warnings] : block.warnings;

  return {
    title: block.title,
    questions: block.questions,
    metadata: {
      pageCount: pages.length,
      questionCount: block.questions.length,
      hasAnswerKey: block.hasAnswerKey,
      sourcePages: {
        questions: bookletPageNumbers(pages.map((page) => page.pageNumber), pageLines, bodyLines.length, groupPages.flat()),
        answerKey: chosen ? (groupPages[groups.indexOf(chosen.group)] ?? []) : [],
      },
    },
    warnings,
  };
}
