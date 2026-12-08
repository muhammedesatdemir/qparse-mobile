/* Splits the pages into body lines (reading order) and answer key groups. */
import { KEY_HEADING_RE, looksLikeKeyGrid } from './answerKey';
import { headingLetter } from './keyGroups';
import type { KeyGroup } from './keyGroups';
import { bodyPages } from './body';
import { splitColumns } from './columns';
import { buildLines } from './lines';
import type { RawPage, RawTextItem } from './types';

export interface CollectedPages {
  /** Body lines of each page. */
  pageLines: string[][];
  groups: KeyGroup[];
  /** PDF page numbers that fed each key group (same order as `groups`). */
  groupPages: number[][];
  /** Question pages after an answer key were left out. */
  skippedLater: boolean;
}

/** A page of questions (many `A)`-style options) rather than a key table. */
function isQuestionPage(items: RawTextItem[]): boolean {
  return items.filter((item) => /^[A-E]\s*\)/.test(item.str.trim())).length >= 4;
}

/**
 * `keepLater`: question pages that follow an answer key belong to a further test block and stay in the body.
 * Without it they are dropped, so that only the first booklet is read.
 */
export function collectPages(pages: RawPage[], keepLater: boolean): CollectedPages {
  const pageLines: string[][] = [];
  const groups: KeyGroup[] = [];
  const groupPages: number[][] = [];
  let inKeySection = false;
  let skippingBooklet = false;

  for (const page of bodyPages(pages)) {
    const items = page.blocks.map((block) => block.item);
    let body = items;

    const heading = items.find((item) => KEY_HEADING_RE.test(item.str));
    if (keepLater && inKeySection && !heading && isQuestionPage(items)) inKeySection = false;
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
  return { pageLines, groups, groupPages, skippedLater: skippingBooklet };
}
