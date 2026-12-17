import { requireOptionalNativeModule } from 'expo';

export interface NativeUnityAds {
  isAvailable(): boolean;
  /** Resolves once the SDK is ready; rejects on any init error. Already initialized: resolves at once. */
  initialize(gameId: string, testMode: boolean): Promise<void>;
  load(placementId: string): Promise<void>;
  /** `completed` means the reward was earned. */
  show(placementId: string): Promise<'completed' | 'skipped'>;
}

/** `null` on iOS, web and Expo Go, where the native module does not exist. Never throws. */
export const unityAds = requireOptionalNativeModule<NativeUnityAds>('QsliceUnityAds');
