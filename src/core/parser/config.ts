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
  /** Top and bottom fraction of the page searched for text that repeats across pages. */
  runningBandFraction: 0.12,
  /** Repeated text must sit at the same height / horizontal position within these page fractions. */
  runningYTolerance: 0.01,
  runningXTolerance: 0.03,
  /** A gap wider than height * this factor separates two running-text segments on one row. */
  segmentGapFactor: 3,
  /**
   * Fallback gutter search when a few items cross the middle: they may be at most this share of the items,
   * each column needs `minColumnShare` of them, and the page needs `minItemsForLooseGutter`.
   */
  maxGutterCrossShare: 0.04,
  minColumnShare: 0.25,
  minItemsForLooseGutter: 12,
  /** Text quality gate thresholds. */
  quality: {
    /** A word this long without any vowel is suspicious (shorter ones are often acronyms). */
    minVowellessLetters: 5,
    maxConsonantRun: 4,
    minShareLetters: 7,
    minVowelShare: 0.15,
    /** A block is broken when this share (and count) of its letters is suspicious. */
    blockShare: 0.5,
    minBlockLetters: 3,
    /** A font is broken when this share (and count) of its letters on a page is suspicious. */
    fontShare: 0.3,
    minFontLetters: 8,
    /** Words of a broken font closer than height * this factor belong to one unreadable run. */
    runGapFactor: 1.5,
    /** How far right of a lone option marker its text may start, as a fraction of page width. */
    orphanReachFraction: 0.4,
  },
  /** Numbering that restarts at 1 after at least this many questions opens a new booklet. */
  minBookletQuestions: 3,
  /** Largest run of unreadable question numbers the parser may skip over to resynchronize. */
  maxNumberGap: 3,
} as const;
