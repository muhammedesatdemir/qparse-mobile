import { describe, expect, it, vi } from 'vitest';
import { playRewardedAd } from '../../src/repair/adSession';
import type { AdEvent, AdHandle } from '../../src/repair/adSession';
import { runSmartRepair } from '../../src/repair/run';
import type { RepairDeps } from '../../src/repair/run';
import type { RepairAccessState } from '../../src/storage/repairs';

/** Keeps its listeners after unsubscribe, like a native event that was already on its way. */
function fakeAd() {
  const listeners = new Map<AdEvent, () => void>();
  const ad = {
    on: (event: AdEvent, listener: () => void) => {
      listeners.set(event, listener);
      return () => undefined;
    },
    load: vi.fn(),
    show: vi.fn(),
    destroy: vi.fn(),
  } satisfies AdHandle;
  return { ad, emit: (event: AdEvent) => listeners.get(event)?.() };
}

function start() {
  const { ad, emit } = fakeAd();
  const controller = new AbortController();
  const onShowing = vi.fn();
  const outcome = playRewardedAd(ad, { signal: controller.signal, onShowing, timeoutMs: 1000 });
  return { ad, emit, controller, onShowing, outcome };
}

describe('playRewardedAd', () => {
  it('shows a loaded ad and reports the reward', async () => {
    const { ad, emit, onShowing, outcome } = start();
    emit('loaded');
    expect(onShowing).toHaveBeenCalledOnce();
    expect(ad.show).toHaveBeenCalledOnce();
    emit('earned');
    emit('closed');
    expect(await outcome).toBe('earned');
  });

  it('never shows an ad that loads after a cancel', async () => {
    const { ad, emit, controller, onShowing, outcome } = start();
    controller.abort();
    expect(await outcome).toBe('cancelled');
    emit('loaded');
    expect(ad.show).not.toHaveBeenCalled();
    expect(onShowing).not.toHaveBeenCalled();
    expect(ad.destroy).toHaveBeenCalledOnce();
  });

  it('loads nothing when already cancelled', async () => {
    const { ad } = fakeAd();
    const controller = new AbortController();
    controller.abort();
    expect(await playRewardedAd(ad, { signal: controller.signal, timeoutMs: 1000 })).toBe('cancelled');
    expect(ad.load).not.toHaveBeenCalled();
  });

  it('ignores a cancel once the ad is on screen', async () => {
    const { emit, controller, outcome } = start();
    emit('loaded');
    controller.abort();
    emit('earned');
    emit('closed');
    expect(await outcome).toBe('earned');
  });

  it('reports a load error as unavailable', async () => {
    const { emit, outcome } = start();
    emit('error');
    expect(await outcome).toBe('unavailable');
  });
});

describe('cancelling the wait', () => {
  const USED: RepairAccessState = { freeSmartRepairUsed: true, smartRepairCredits: 0, lastFallbackDay: null };

  function deps(controller: AbortController, over: Partial<RepairDeps>) {
    const writeAccess = vi.fn(async () => undefined);
    const renderPages = vi.fn(async () => []);
    const value: RepairDeps = {
      today: '2026-01-02',
      readAccess: async () => USED,
      writeAccess,
      showAd: async () => 'cancelled',
      signal: controller.signal,
      isOnline: async () => true,
      renderPages,
      request: async () => ({ questions: [], answerKey: [] }),
      apply: async () => 0,
      onStage: () => undefined,
      ...over,
    };
    return { value, writeAccess, renderPages };
  }

  it('consumes nothing', async () => {
    const { value, writeAccess, renderPages } = deps(new AbortController(), {});
    expect(await runSmartRepair(value)).toEqual({ status: 'cancelled' });
    expect(writeAccess).not.toHaveBeenCalled();
    expect(renderPages).not.toHaveBeenCalled();
  });

  it('also stops during the connection check, without waiting for it or using the fallback', async () => {
    const controller = new AbortController();
    const { value, writeAccess, renderPages } = deps(controller, {
      showAd: async () => 'unavailable',
      isOnline: () => {
        controller.abort();
        return new Promise<boolean>(() => undefined);
      },
    });
    expect(await runSmartRepair(value)).toEqual({ status: 'cancelled' });
    expect(writeAccess).not.toHaveBeenCalled();
    expect(renderPages).not.toHaveBeenCalled();
  });
});
