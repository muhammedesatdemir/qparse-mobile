/* Quality gate: which blocks of a text-layer page cannot be trusted and should be re-read from the image. */
import { bodyPages } from './body';
import { PARSER_CONFIG } from './config';
import type { LayoutBlock, LayoutPage } from './layout';
import { measureText } from './readability';
import type { Readability } from './readability';
import type { RawPage, RawTextItem } from './types';

/** A page area whose text should come from OCR instead of the text layer. */
export interface Region {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface PageDefects {
  pageNumber: number;
  /** Items whose text is unreadable. */
  broken: RawTextItem[];
  regions: Region[];
}

const blockRegion = (b: LayoutBlock, right = b.x + b.width): Region => ({
  left: b.x,
  right,
  bottom: b.y - b.height * 0.3,
  top: b.y + b.height,
});

/** A block is broken on its own evidence, or because its font is broken and it shows any symptom. */
function brokenBlocks(page: LayoutPage): LayoutBlock[] {
  const { blockShare, fontShare, minBlockLetters, minFontLetters } = PARSER_CONFIG.quality;
  const scored = page.blocks.filter((b) => b.source === 'pdf').map((block) => ({ block, score: measureText(block.text) }));
  const fonts = new Map<string, Readability>();
  for (const { block, score } of scored) {
    const font = fonts.get(block.fontName ?? '') ?? { letters: 0, suspicious: 0 };
    fonts.set(block.fontName ?? '', { letters: font.letters + score.letters, suspicious: font.suspicious + score.suspicious });
  }
  return scored
    .filter(({ block, score }) => {
      if (score.suspicious === 0) return false;
      if (score.suspicious >= minBlockLetters && score.suspicious / score.letters >= blockShare) return true;
      const font = block.fontName === undefined ? undefined : fonts.get(block.fontName);
      return !!font && font.suspicious >= minFontLetters && font.suspicious / font.letters >= fontShare;
    })
    .map(({ block }) => block);
}

/** Option markers with nothing beside them and no wrapped text below: their text is missing or misplaced. */
function orphanLabels(page: LayoutPage): Region[] {
  const reach = page.width * PARSER_CONFIG.quality.orphanReachFraction;
  return page.blocks.flatMap((label) => {
    if (label.source !== 'pdf' || !/^[A-E]\s*\)$/.test(label.text)) return [];
    const near = page.blocks.filter((b) => b !== label && b.x > label.x && b.x < label.x + reach);
    const beside = near.some((b) => Math.abs(b.y - label.y) <= label.height * 0.7);
    const below = near.some(
      (b) => label.y - b.y > 0 && label.y - b.y <= label.height * 1.8 && !/^(?:[A-E]\s*\)|\d{1,3}\s*[.)])/.test(b.text),
    );
    return beside || below ? [] : [blockRegion(label, label.x + reach)];
  });
}

/** Pages that need OCR help, with the areas concerned. Running text is excluded, so a bad footer costs nothing. */
export function findTextDefects(pages: RawPage[]): PageDefects[] {
  return bodyPages(pages).flatMap((page) => {
    const broken = brokenBlocks(page);
    const regions = [...broken.map((b) => blockRegion(b)), ...orphanLabels(page)];
    return regions.length === 0 ? [] : [{ pageNumber: page.pageNumber, broken: broken.map((b) => b.item), regions }];
  });
}
