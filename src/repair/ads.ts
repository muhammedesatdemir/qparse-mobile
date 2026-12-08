/**
 * Rewarded ads. The SDK is required lazily: nothing ad related loads until the user asks for a repair,
 * and builds without the native module (Expo Go) simply have no ad.
 */
import { AD_LOAD_TIMEOUT_MS, REWARDED_AD_UNIT_ID } from '../config/aiRepair';
import { unlessAborted } from './abort';
import { playRewardedAd } from './adSession';
import type { AdEvent, AdHandle, AdSessionOptions } from './adSession';
import type { AdOutcome } from './run';

type AdsModule = typeof import('react-native-google-mobile-ads');

function loadSdk(): AdsModule | null {
  try {
    return require('react-native-google-mobile-ads') as AdsModule;
  } catch {
    return null;
  }
}

/** Consent (where the law asks for it) comes before the SDK starts requesting ads. */
async function prepare(sdk: AdsModule): Promise<boolean> {
  try {
    await sdk.AdsConsent.gatherConsent();
  } catch (error) {
    console.warn('Ad consent could not be gathered:', error);
  }
  if (!(await sdk.AdsConsent.getConsentInfo()).canRequestAds) return false;
  await sdk.default().setRequestConfiguration({ maxAdContentRating: sdk.MaxAdContentRating.T });
  await sdk.default().initialize();
  return true;
}

/** The SDK's ad behind the small surface `playRewardedAd` needs. */
function createAd(sdk: AdsModule): AdHandle {
  // Real ad units in development builds break AdMob policy.
  const ad = sdk.RewardedAd.createForAdRequest(__DEV__ ? sdk.TestIds.REWARDED : REWARDED_AD_UNIT_ID);
  const events = {
    loaded: sdk.RewardedAdEventType.LOADED,
    earned: sdk.RewardedAdEventType.EARNED_REWARD,
    closed: sdk.AdEventType.CLOSED,
    error: sdk.AdEventType.ERROR,
  } as const;
  return {
    on: (event: AdEvent, listener) => ad.addAdEventListener(events[event], listener),
    load: () => ad.load(),
    show: () => ad.show(),
    destroy: () => ad.destroy(),
  };
}

export async function showRewardedAd(options: Omit<AdSessionOptions, 'timeoutMs'> = {}): Promise<AdOutcome> {
  const sdk = loadSdk();
  if (!sdk) return 'unavailable';
  try {
    const ready = await unlessAborted(prepare(sdk), options.signal, false);
    if (options.signal?.aborted) return 'cancelled';
    if (!ready) return 'unavailable';
    return await playRewardedAd(createAd(sdk), { ...options, timeoutMs: AD_LOAD_TIMEOUT_MS });
  } catch (error) {
    console.warn('Rewarded ad failed:', error);
    return 'unavailable';
  }
}

/** Whether the law gives this user a way back into the ad consent choices. */
export async function needsAdPrivacyOptions(): Promise<boolean> {
  const sdk = loadSdk();
  if (!sdk) return false;
  try {
    const info = await sdk.AdsConsent.getConsentInfo();
    return info.privacyOptionsRequirementStatus === sdk.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch {
    return false;
  }
}

export async function showAdPrivacyOptions(): Promise<void> {
  await loadSdk()?.AdsConsent.showPrivacyOptionsForm();
}
