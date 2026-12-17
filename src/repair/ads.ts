/**
 * Rewarded ads (Unity Ads). The native module is required lazily: nothing ad related loads until the user asks
 * for a repair, and builds without it (iOS, Expo Go) simply have no ad. There is no simulated reward.
 */
import { unityAds } from '../../modules/qslice-unityads';
import { AD_LOAD_TIMEOUT_MS, UNITY_GAME_ID, UNITY_REWARDED_PLACEMENT_ID } from '../config/aiRepair';
import { playRewardedAd } from './adSession';
import type { AdSessionOptions } from './adSession';
import type { AdOutcome } from './run';
import { createUnityAd } from './unityAd';

export async function showRewardedAd(options: Omit<AdSessionOptions, 'timeoutMs'> = {}): Promise<AdOutcome> {
  if (options.signal?.aborted) return 'cancelled';
  if (!unityAds?.isAvailable()) return 'unavailable';
  try {
    // Test ads in development builds only: a release build can never request test ads.
    const ad = createUnityAd(unityAds, { gameId: UNITY_GAME_ID, placementId: UNITY_REWARDED_PLACEMENT_ID, testMode: __DEV__ });
    return await playRewardedAd(ad, { ...options, timeoutMs: AD_LOAD_TIMEOUT_MS });
  } catch (error) {
    console.warn('Rewarded ad failed:', error);
    return 'unavailable';
  }
}
