/** What one deck may offer. Pure, so the turn limit and the lock are unit tested. */
import { MAX_REPAIR_TURNS } from '../config/aiRepair';
import type { DeckSource, RepairAccessState } from '../storage/repairs';
import { offerFor } from './access';
import type { RepairOffer } from './access';
import { pendingPages, pickRepairPages } from './pages';
import type { RepairScope } from './pages';

export interface DeckRepair {
  /**
   * `null` when a repair cannot be started: every question page repaired, all turns used, no stored PDF,
   * unsupported build or no Worker.
   */
  offer: RepairOffer | null;
  /** The next turn; present exactly when `offer` is. */
  scope: RepairScope | null;
  turnsUsed: number;
  canRevert: boolean;
  /** Point it out unasked: the read looks damaged, nothing was repaired yet and the hint was not closed. */
  suggest: boolean;
}

export const NO_REPAIR: DeckRepair = { offer: null, scope: null, turnsUsed: 0, canRevert: false, suggest: false };

export function describeDeckRepair(input: {
  source: DeckSource | null;
  /** The stored PDF exists, this build can render it and the Worker is configured. */
  available: boolean;
  access: RepairAccessState;
  canRevert: boolean;
}): DeckRepair {
  const { source, available, access, canRevert } = input;
  const turnsUsed = source?.repairTurnsUsed ?? 0;
  const closed = { ...NO_REPAIR, turnsUsed, canRevert };
  if (!source || !available || turnsUsed >= MAX_REPAIR_TURNS) return closed;
  // The same pages are never sent twice, so nothing pending means nothing to pay for.
  if (pendingPages(source.pages, source.repairedQuestionPages).length === 0) return closed;
  return {
    offer: offerFor(access),
    scope: pickRepairPages(source.pages, source.repairedQuestionPages, turnsUsed),
    turnsUsed,
    canRevert,
    suggest: turnsUsed === 0 && source.lowConfidence && !source.suggestionDismissed,
  };
}
