/** Unity Ads behind the small `AdHandle` surface. No SDK import, so it runs under Vitest. */
import type { AdEvent, AdHandle } from './adSession';

export interface UnityNative {
  initialize: (gameId: string, testMode: boolean) => Promise<void>;
  load: (placementId: string) => Promise<void>;
  show: (placementId: string) => Promise<'completed' | 'skipped'>;
}

export interface UnityAdConfig {
  gameId: string;
  placementId: string;
  testMode: boolean;
}

export function createUnityAd(native: UnityNative, { gameId, placementId, testMode }: UnityAdConfig): AdHandle {
  const listeners: Record<AdEvent, Set<() => void>> = { loaded: new Set(), earned: new Set(), closed: new Set(), error: new Set() };
  let destroyed = false;
  const emit = (event: AdEvent) => {
    if (!destroyed) [...listeners[event]].forEach((listener) => listener());
  };
  return {
    on: (event, listener) => {
      listeners[event].add(listener);
      return () => listeners[event].delete(listener);
    },
    load: () => {
      native
        .initialize(gameId, testMode)
        .then(() => native.load(placementId))
        .then(() => emit('loaded'), () => emit('error'));
    },
    show: () =>
      native.show(placementId).then(
        (state) => {
          // Only a completed view earns the reward; a skipped one just closes.
          if (state === 'completed') emit('earned');
          emit('closed');
        },
        () => emit('error'),
      ),
    destroy: () => {
      destroyed = true;
      Object.values(listeners).forEach((set) => set.clear());
    },
  };
}
