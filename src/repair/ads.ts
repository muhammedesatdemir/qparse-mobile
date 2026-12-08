/**
 * Rewarded ads. The SDK is required lazily: nothing ad related loads until the user asks for a repair,
 * and builds without the native module (Expo Go) simply have no ad.
 */
import { AD_LOAD_TIMEOUT_MS, REWARDED_AD_UNIT_ID } from '../config/aiRepair';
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

export async function showRewardedAd(): Promise<AdOutcome> {
  const sdk = loadSdk();
  if (!sdk) return 'unavailable';
  try {
    if (!(await prepare(sdk))) return 'unavailable';
    // Real ad units in development builds break AdMob policy.
    const ad = sdk.RewardedAd.createForAdRequest(__DEV__ ? sdk.TestIds.REWARDED : REWARDED_AD_UNIT_ID);
    return await new Promise<AdOutcome>((resolve) => {
      let earned = false;
      const subscriptions: (() => void)[] = [];
      const finish = (outcome: AdOutcome) => {
        clearTimeout(timer);
        subscriptions.forEach((unsubscribe) => unsubscribe());
        ad.destroy(); // one ad per tap: nothing is preloaded or retried in the background
        resolve(outcome);
      };
      const timer = setTimeout(() => finish('unavailable'), AD_LOAD_TIMEOUT_MS);
      subscriptions.push(
        ad.addAdEventListener(sdk.RewardedAdEventType.LOADED, () => {
          clearTimeout(timer);
          Promise.resolve(ad.show()).catch(() => finish('unavailable'));
        }),
        ad.addAdEventListener(sdk.RewardedAdEventType.EARNED_REWARD, () => {
          earned = true;
        }),
        ad.addAdEventListener(sdk.AdEventType.CLOSED, () => finish(earned ? 'earned' : 'dismissed')),
        ad.addAdEventListener(sdk.AdEventType.ERROR, () => finish(earned ? 'earned' : 'unavailable')),
      );
      ad.load();
    });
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
