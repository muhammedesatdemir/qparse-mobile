/* Puts OCR text into the unreadable areas of a text-layer page; readable text elsewhere is kept. */
import type { PageDefects, Region } from './quality';
import type { RawPage, RawTextItem } from './types';

const box = (item: RawTextItem): Region => ({
  left: item.x,
  right: item.x + item.width,
  bottom: item.y - item.height * 0.3,
  top: item.y + item.height,
});

/** The line's vertical middle falls in the region and the two overlap horizontally. */
function touches(item: RawTextItem, region: Region): boolean {
  const middle = item.y + item.height * 0.35;
  return middle >= region.bottom && middle <= region.top && item.x < region.right && item.x + item.width > region.left;
}

function covers(region: Region, item: RawTextItem): boolean {
  const x = item.x + item.width / 2;
  const y = item.y + item.height * 0.35;
  return x >= region.left && x <= region.right && y >= region.bottom && y <= region.top;
}

/**
 * OCR lines that touch a defective region replace everything they cover; unreadable items are dropped.
 * `ocr` must use the same page coordinates. An empty OCR result leaves the page as it was.
 */
export function mergeOcr(page: RawPage, ocr: RawPage, defects: PageDefects): RawPage {
  if (ocr.items.length === 0) return page;
  const adopted = ocr.items.filter((line) => defects.regions.some((region) => touches(line, region)));
  const replaced = adopted.map(box);
  const broken = new Set(defects.broken);
  const kept = page.items.filter((item) => !broken.has(item) && !replaced.some((region) => covers(region, item)));
  return { ...page, items: [...kept, ...adopted.map((item): RawTextItem => ({ ...item, source: 'ocr' }))] };
}
