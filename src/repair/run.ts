/** One Smart Repair from right to result. Every side effect is injected, so the rules are unit tested. */
import type { RepairAccessState } from '../storage/repairs';
import { unlessAborted } from './abort';
import { addCredit, canUseFallback, consume, offerFor } from './access';
import type { RepairGrant } from './access';
import { RepairError } from './client';
import type { PageImage } from './client';
import type { RepairResult } from './response';

export type AdOutcome = 'earned' | 'dismissed' | 'unavailable' | 'cancelled';
export type RepairStage = 'preparing' | 'analyzing';

export interface RepairDeps {
  today: string;
  readAccess: () => Promise<RepairAccessState>;
  writeAccess: (state: RepairAccessState) => Promise<void>;
  showAd: () => Promise<AdOutcome>;
  /** Aborted when the user gives up waiting for the ad. */
  signal?: AbortSignal;
  isOnline: () => Promise<boolean>;
  renderPages: () => Promise<PageImage[]>;
  request: (pages: PageImage[]) => Promise<RepairResult>;
  /** Backs up and writes the result. Returns the number of questions changed or added. */
  apply: (result: RepairResult) => Promise<number>;
  onStage: (stage: RepairStage) => void;
}

export type RepairOutcome =
  | { status: 'done'; changed: number }
  /** The user closed the ad before the reward. */
  | { status: 'ad-dismissed' }
  /** The user stopped waiting before an ad was shown. Nothing was consumed. */
  | { status: 'cancelled' }
  /** No ad could be loaded and today's fallback is used up. */
  | { status: 'no-ad' }
  /** No internet connection, or it dropped on the way. Nothing was consumed. */
  | { status: 'offline' }
  /** Service busy or too slow. Nothing was consumed. */
  | { status: 'busy' }
  /** Anything else. Nothing was consumed. */
  | { status: 'failed' };

async function grantRight(deps: RepairDeps): Promise<RepairGrant | 'ad-dismissed' | 'cancelled' | 'no-ad' | 'offline'> {
  const state = await deps.readAccess();
  const offer = offerFor(state);
  if (offer !== 'ad') return offer;

  const ad = await deps.showAd();
  if (ad === 'dismissed') return 'ad-dismissed';
  if (ad === 'cancelled') return 'cancelled';
  if (ad === 'unavailable') {
    // Being offline also leaves no ad; the fallback is only for an ad network with nothing to show.
    const online = await unlessAborted(deps.isOnline(), deps.signal, true);
    if (deps.signal?.aborted) return 'cancelled';
    if (!online) return 'offline';
    return canUseFallback(state, deps.today) ? 'fallback' : 'no-ad';
  }
  // Saved before the repair starts: the credit survives a failure or the app being closed.
  await deps.writeAccess(addCredit(state));
  return 'credit';
}

export async function runSmartRepair(deps: RepairDeps): Promise<RepairOutcome> {
  const grant = await grantRight(deps);
  if (grant === 'ad-dismissed' || grant === 'cancelled' || grant === 'no-ad' || grant === 'offline') return { status: grant };

  let changed: number;
  try {
    deps.onStage('preparing');
    const pages = await deps.renderPages();
    deps.onStage('analyzing');
    changed = await deps.apply(await deps.request(pages));
  } catch (error) {
    if (error instanceof RepairError && error.code !== 'failed') return { status: error.code === 'network' ? 'offline' : 'busy' };
    console.warn('Smart repair failed:', error);
    return { status: 'failed' };
  }
  await deps.writeAccess(consume(await deps.readAccess(), grant, deps.today));
  return { status: 'done', changed };
}
