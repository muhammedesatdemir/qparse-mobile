/** What one deck may offer. Pure, so the "one repair per deck" rule is unit tested. */
import type { DeckSource, RepairAccessState } from '../storage/repairs';
import { offerFor } from './access';
import type { RepairOffer } from './access';
import { pickRepairPages } from './pages';
import type { RepairScope } from './pages';

export interface DeckRepair {
  /** `null` when a repair cannot be started: already repaired, no stored PDF, unsupported build or no Worker. */
  offer: RepairOffer | null;
  scope: RepairScope | null;
  repaired: boolean;
  canRevert: boolean;
  /** Point it out unasked: the read looks damaged and the user has not closed the hint. */
  suggest: boolean;
}

export const NO_REPAIR: DeckRepair = { offer: null, scope: null, repaired: false, canRevert: false, suggest: false };

export function describeDeckRepair(input: {
  source: DeckSource | null;
  /** The stored PDF exists, this build can render it and the Worker is configured. */
  available: boolean;
  access: RepairAccessState;
  canRevert: boolean;
}): DeckRepair {
  const { source, available, access, canRevert } = input;
  const repaired = source?.repaired ?? false;
  if (!source || repaired || !available) return { ...NO_REPAIR, repaired, canRevert };
  return {
    offer: offerFor(access),
    scope: pickRepairPages(source.pages),
    repaired,
    canRevert,
    suggest: source.lowConfidence && !source.suggestionDismissed,
  };
}
