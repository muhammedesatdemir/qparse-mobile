/** All tunable parser thresholds live here. */
export const PARSER_CONFIG = {
  /** Text rotated or skewed by more than this many degrees is dropped (watermarks). */
  maxTiltDegrees: 1,
  /**
   * Fraction of page height treated as header band (top) and footer band (bottom).
   * Real pages start body text as high as ~94% of the page height, so the header band stays thin.
   */
  headerFraction: 0.05,
  footerFraction: 0.04,
  /**
   * Scanned (OCR) pages carry a multi-line legal notice that sits higher than a digital footer.
   * Used instead of `footerFraction` for pages flagged `scanned`; `footerKeepPattern` still protects key lines.
   */
  scannedFooterFraction: 0.07,
  /**
   * A line just above the footer band that touches a dropped footer line is the start of the same
   * notice (e.g. the first line of a wrapped legal text). Only lines in the lowest `footerBleedZone`
   * of the page qualify, and only within `footerBleedFactor` line heights of a dropped line.
   */
  footerBleedZone: 0.1,
  footerBleedFactor: 1.6,
  /** Footer-band text that is still kept: compact answer key lines such as `1-A-(100001)`. */
  footerKeepPattern: /\(\d{4,}\)|s[ıiİI]ra\s*-\s*cevap/i,
  /** Items wider than this fraction of the page are full-width, not column text. */
  wideItemFraction: 0.55,
  /**
   * Top and bottom fraction of the page where titles and legal notices live. Items there never take part in
   * finding the column gutter, and one that crosses the gutter is full-width, not column text.
   */
  edgeZoneFraction: 0.12,
  /** The column gutter's center must fall inside this fraction range of page width. */
  gutterBand: { min: 0.35, max: 0.65 },
  /** Minimum gutter width as a fraction of page width. */
  minGutterFraction: 0.02,
  /** Minimum item count on each side for a gutter to count as a real column split. */
  minItemsPerColumn: 2,
  /** Items belong to one line if baselines differ by less than height * this factor. */
  lineToleranceFactor: 0.5,
  /** A horizontal gap wider than height * this factor becomes a space. */
  wordGapFactor: 0.15,
} as const;
