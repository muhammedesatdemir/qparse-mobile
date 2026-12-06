/** Design tokens for the light theme. Screens and components import from here only. */
export const colors = {
  canvas: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  brand: '#2563EB',
  brandSoft: '#DBEAFE',
  correct: '#16A34A',
  correctSoft: '#DCFCE7',
  wrong: '#DC2626',
  wrongSoft: '#FEE2E2',
  warn: '#D97706',
  warnSoft: '#FEF3C7',
  onBrand: '#FFFFFF',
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
  shadowColor: '#0F172A',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
} as const;
