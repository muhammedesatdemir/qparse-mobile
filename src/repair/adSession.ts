/** One rewarded ad from load to close. SDK free, so the cancel races are unit tested. */
import type { AdOutcome } from './run';

export type AdEvent = 'loaded' | 'earned' | 'closed' | 'error';

export interface AdHandle {
  on: (event: AdEvent, listener: () => void) => () => void;
  load: () => void;
  show: () => unknown;
  destroy: () => void;
}

export interface AdSessionOptions {
  /** Aborting before the ad is on screen cancels it; afterwards it is ignored. */
  signal?: AbortSignal;
  /** The ad has loaded and is about to cover the screen. */
  onShowing?: () => void;
  timeoutMs: number;
}

export function playRewardedAd(ad: AdHandle, { signal, onShowing, timeoutMs }: AdSessionOptions): Promise<AdOutcome> {
  return new Promise<AdOutcome>((resolve) => {
    let earned = false;
    let done = false;
    const subscriptions: (() => void)[] = [];
    const cancel = () => finish('cancelled');
    const finish = (outcome: AdOutcome) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      subscriptions.forEach((unsubscribe) => unsubscribe());
      ad.destroy(); // one ad per tap: nothing is preloaded or retried in the background
      resolve(outcome);
    };
    const timer = setTimeout(() => finish('unavailable'), timeoutMs);
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel);
    subscriptions.push(
      ad.on('loaded', () => {
        if (done) return; // a load that arrives after a cancel or a timeout is never shown
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        onShowing?.();
        new Promise((shown) => shown(ad.show())).catch(() => finish('unavailable'));
      }),
      ad.on('earned', () => {
        earned = true;
      }),
      ad.on('closed', () => finish(earned ? 'earned' : 'dismissed')),
      ad.on('error', () => finish(earned ? 'earned' : 'unavailable')),
    );
    ad.load();
  });
}
