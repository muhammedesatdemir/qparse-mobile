/** All tunable parser thresholds live here. */
export const PARSER_CONFIG = {
  /** Text rotated or skewed by more than this many degrees is dropped (watermarks). */
  maxTiltDegrees: 1,
  /** Fraction of page height treated as header band (top) and footer band (bottom). */
  headerFraction: 0.07,
  footerFraction: 0.06,
  /** Items wider than this fraction of the page are full-width, not column text. */
  wideItemFraction: 0.6,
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
