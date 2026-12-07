/* Quality gate: which blocks of a text-layer page cannot be trusted and should be re-read from the image. */
import { bodyPages } from './body';
import { PARSER_CONFIG } from './config';
import type { LayoutBlock, LayoutPage } from './layout';
import { groupRows } from './lines';
import { measureText } from './readability';
import type { Readability } from './readability';
import { textRuns } from './runs';
import type { TextRun } from './runs';
import type { RawPage } from './types';

export interface PageDefects {
  pageNumber: number;
  runs: TextRun[];
}

/**
 * Blocks that touch each other in one font are one word split by the PDF; it is judged as a whole
 * (a lone `)` and a lone `JSLJ` look harmless, `)JSLJ` does not).
 */
function words(blocks: LayoutBlock[]): { parts: LayoutBlock[]; text: string }[] {
  const byItem = new Map(blocks.map((b) => [b.item, b]));
  return groupRows(blocks.map((b) => b.item)).flatMap((row) => {
    const result: { parts: LayoutBlock[]; text: string }[] = [];
    for (const block of row.flatMap((item) => byItem.get(item) ?? [])) {
      const word = result[result.length - 1];
      const last = word?.parts[word.parts.length - 1];
      if (word && last && last.fontName === block.fontName && block.x - (last.x + last.width) <= block.height * PARSER_CONFIG.wordGapFactor) {
        word.parts.push(block);
        word.text += block.text;
      } else {
        result.push({ parts: [block], text: block.text });
      }
    }
    return result;
  });
}

/** A block is broken on its own evidence, or because its font is broken and it shows any symptom. */
function brokenBlocks(page: LayoutPage): LayoutBlock[] {
  const { blockShare, fontShare, minBlockLetters, minFontLetters } = PARSER_CONFIG.quality;
  const scored = words(page.blocks.filter((b) => b.source === 'pdf')).map(({ parts, text }) => ({
    parts,
    fontName: parts[0]?.fontName,
    score: measureText(text),
  }));
  const fonts = new Map<string, Readability>();
  for (const { fontName, score } of scored) {
    const font = fonts.get(fontName ?? '') ?? { letters: 0, suspicious: 0 };
    fonts.set(fontName ?? '', { letters: font.letters + score.letters, suspicious: font.suspicious + score.suspicious });
  }
  return scored
    .filter(({ fontName, score }) => {
      if (score.suspicious === 0) return false;
      if (score.suspicious >= minBlockLetters && score.suspicious / score.letters >= blockShare) return true;
      const font = fontName === undefined ? undefined : fonts.get(fontName);
      return !!font && font.suspicious >= minFontLetters && font.suspicious / font.letters >= fontShare;
    })
    .flatMap(({ parts }) => parts);
}

/** Pages that need OCR help, with the runs concerned. Running text is excluded, so a bad footer costs nothing. */
export function findTextDefects(pages: RawPage[]): PageDefects[] {
  return bodyPages(pages).flatMap((page) => {
    const runs = textRuns(page, new Set(brokenBlocks(page)));
    return runs.length === 0 ? [] : [{ pageNumber: page.pageNumber, runs }];
  });
}
