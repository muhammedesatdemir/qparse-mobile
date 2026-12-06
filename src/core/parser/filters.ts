import { PARSER_CONFIG } from './config';
import type { RawPage, RawTextItem } from './types';

const RAD_TO_DEG = 180 / Math.PI;

/** True when the item's text matrix has no meaningful rotation or skew. */
export function isUpright(item: RawTextItem): boolean {
  const [a = 1, b = 0, c = 0, d = 1] = item.transform;
  const rotation = Math.abs(Math.atan2(b, a)) * RAD_TO_DEG;
  const skew = Math.abs(Math.atan2(c, d)) * RAD_TO_DEG;
  return rotation <= PARSER_CONFIG.maxTiltDegrees && skew <= PARSER_CONFIG.maxTiltDegrees;
}

/** Drops rotated / skewed items (diagonal watermarks). */
export function dropRotated(items: RawTextItem[]): RawTextItem[] {
  return items.filter(isUpright);
}

/** Drops items whose baseline lies in the header or footer band (answer key text survives the footer). */
export function cropMargins(
  items: RawTextItem[],
  pageHeight: number,
  footerFraction: number = PARSER_CONFIG.footerFraction,
): RawTextItem[] {
  const { footerKeepPattern, footerBleedZone, footerBleedFactor } = PARSER_CONFIG;
  const top = pageHeight * (1 - PARSER_CONFIG.headerFraction);
  const bottom = pageHeight * footerFraction;
  const lowZone = pageHeight * footerBleedZone;
  const inFooter = (item: RawTextItem): boolean => item.y <= bottom && !footerKeepPattern.test(item.str);
  const droppedFooter = items.filter(inFooter);

  return items.filter((item) => {
    if (item.y >= top || inFooter(item)) return false;
    const bleeds =
      item.y < lowZone &&
      !footerKeepPattern.test(item.str) &&
      droppedFooter.some((footer) => item.y - footer.y <= item.height * footerBleedFactor);
    return !bleeds;
  });
}

/** Pipeline step 1-2: whitespace-only items, rotated text, header/footer bands. */
export function filterPageItems(page: RawPage): RawTextItem[] {
  const nonEmpty = page.items.filter((item) => item.str.trim() !== '');
  const footerFraction = page.scanned ? PARSER_CONFIG.scannedFooterFraction : PARSER_CONFIG.footerFraction;
  return cropMargins(dropRotated(nonEmpty), page.height, footerFraction);
}
