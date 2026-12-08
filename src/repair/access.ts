/** Who may run a repair. A right is only consumed after a repair succeeded. */
import type { RepairAccessState } from '../storage/repairs';

/** What starting a repair would take right now. */
export type RepairOffer = 'free' | 'credit' | 'ad';
/** The right a running repair was started with. */
export type RepairGrant = 'free' | 'credit' | 'fallback';

export function offerFor(state: RepairAccessState): RepairOffer {
  if (!state.freeSmartRepairUsed) return 'free';
  return state.smartRepairCredits > 0 ? 'credit' : 'ad';
}

export const addCredit = (state: RepairAccessState): RepairAccessState => ({ ...state, smartRepairCredits: state.smartRepairCredits + 1 });

/** One repair a day without an ad, for when no ad could be loaded. */
export const canUseFallback = (state: RepairAccessState, today: string): boolean => state.lastFallbackDay !== today;

export function consume(state: RepairAccessState, grant: RepairGrant, today: string): RepairAccessState {
  switch (grant) {
    case 'free':
      return { ...state, freeSmartRepairUsed: true };
    case 'credit':
      return { ...state, smartRepairCredits: Math.max(0, state.smartRepairCredits - 1) };
    case 'fallback':
      return { ...state, lastFallbackDay: today };
  }
}

/** Local calendar day, `YYYY-MM-DD`. */
export function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
