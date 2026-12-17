import { describe, expect, it, vi } from 'vitest';
import { playRewardedAd } from '../../src/repair/adSession';
import { createUnityAd } from '../../src/repair/unityAd';
import type { UnityNative } from '../../src/repair/unityAd';

const config = { gameId: 'game', placementId: 'rewarded', testMode: true };
const native = (overrides: Partial<UnityNative> = {}): UnityNative => ({
  initialize: vi.fn(async () => {}),
  load: vi.fn(async () => {}),
  show: vi.fn(async () => 'completed' as const),
  ...overrides,
});
const play = (n: UnityNative) => playRewardedAd(createUnityAd(n, config), { timeoutMs: 1000 });

describe('Unity ad', () => {
  it('initializes with the test mode it was given, then loads the placement', async () => {
    const n = native();
    expect(await play(n)).toBe('earned');
    expect(n.initialize).toHaveBeenCalledWith('game', true);
    expect(n.load).toHaveBeenCalledWith('rewarded');
    expect(n.show).toHaveBeenCalledWith('rewarded');
  });

  it('gives no reward when the ad is skipped', async () => {
    expect(await play(native({ show: async () => 'skipped' }))).toBe('dismissed');
  });

  it('is unavailable when init fails, and never loads', async () => {
    const n = native({ initialize: async () => Promise.reject(new Error('init')) });
    expect(await play(n)).toBe('unavailable');
    expect(n.load).not.toHaveBeenCalled();
  });

  it('is unavailable on no fill', async () => {
    expect(await play(native({ load: async () => Promise.reject(new Error('NO_FILL')) }))).toBe('unavailable');
  });

  it('is unavailable when showing fails', async () => {
    expect(await play(native({ show: async () => Promise.reject(new Error('show')) }))).toBe('unavailable');
  });

  it('times out without a reward when the SDK never answers', async () => {
    const n = native({ load: () => new Promise(() => {}) });
    expect(await playRewardedAd(createUnityAd(n, config), { timeoutMs: 20 })).toBe('unavailable');
    expect(n.show).not.toHaveBeenCalled();
  });
});
