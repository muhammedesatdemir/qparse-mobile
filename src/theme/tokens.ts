/** Design tokens: "paper & ink". Screens and components import from here only. */
export const colors = {
  canvas: '#F6F5F1',
  card: '#FFFFFF',
  border: '#E4E2DC',
  /** Primary text and the primary action. */
  ink: '#18181B',
  onInk: '#FFFFFF',
  /** Warm neutral fill for selected and highlighted surfaces. */
  tint: '#EFEDE6',
  text: '#18181B',
  muted: '#57534E',
  faint: '#78716C',
  /** Fountain-pen navy: the one signature accent (selection, progress, current position). */
  accent: '#2B4C7E',
  accentSoft: '#EEF3F9',
  accentBorder: '#C7D6EA',
  // Semantic colors are reserved for feedback; they never double as brand accents.
  correct: '#15803D',
  correctSoft: '#DCFCE7',
  wrong: '#B91C1C',
  wrongSoft: '#FEE2E2',
  warn: '#B45309',
  warnSoft: '#FEF3C7',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = { title: 28, heading: 20, body: 16, small: 13 } as const;

export const layout = {
  /** Content never stretches beyond this on tablets. */
  maxWidth: 720,
  /** Minimum touch target edge. */
  minTouch: 48,
} as const;

export const shadow = {
  shadowColor: '#18181B',
  shadowOpacity: 0.05,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;
