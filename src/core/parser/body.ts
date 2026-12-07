/* Shared first stages: layout IR, running header/footer removal, then the narrow fixed margin bands. */
import { PARSER_CONFIG } from './config';
import { cropMargins } from './filters';
import { removeRunningText } from './furniture';
import { toLayoutPage } from './layout';
import type { LayoutPage } from './layout';
import type { RawPage } from './types';

/** Pages reduced to their body blocks. */
export function bodyPages(pages: RawPage[]): LayoutPage[] {
  return removeRunningText(pages.map(toLayoutPage)).map((layout, i) => {
    const footer = pages[i]?.scanned ? PARSER_CONFIG.scannedFooterFraction : PARSER_CONFIG.footerFraction;
    const kept = new Set(cropMargins(layout.blocks.map((b) => b.item), layout.height, footer));
    return { ...layout, blocks: layout.blocks.filter((b) => kept.has(b.item)) };
  });
}
