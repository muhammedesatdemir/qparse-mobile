/** Smart Repair settings. Nothing here is secret: the OpenAI key lives only in the Worker. */

/** The URL printed by `wrangler deploy`. The repair card stays hidden unless it is an `https://` address. */
export const WORKER_URL = 'https://qslice-repair.muhammedsatdemir02.workers.dev';

/** Pages must never travel unencrypted. */
export const isWorkerConfigured = (url: string = WORKER_URL): boolean => url.startsWith('https://');

export const CLIENT_HEADER = { 'X-App-Client': 'qslice-mobile' } as const;

/** Unity Ads (Android). These ids are public; they identify the app, they are not secrets. */
export const UNITY_GAME_ID = '800538751';
export const UNITY_REWARDED_PLACEMENT_ID = 'BP_Rewarded_Android';
/** Defined for later; no screen shows an interstitial. */
export const UNITY_INTERSTITIAL_PLACEMENT_ID = 'BP_Interstitial_Android';

/** Must not exceed the Worker's own limit. */
export const MAX_REPAIR_PAGES = 6;
/** At most this many of them are answer key pages that hold no questions. */
export const MAX_KEY_PAGES = 2;
/**
 * Successful repairs per deck grow with its length: one per `QUESTION_PAGES_PER_TURN` question pages, within
 * these bounds. The same question pages are never sent twice.
 */
export const MIN_REPAIR_TURNS = 2;
export const MAX_REPAIR_TURNS = 5;
export const QUESTION_PAGES_PER_TURN = 5;
export const PAGE_IMAGE_MAX_SIDE = 1300;
export const PAGE_IMAGE_QUALITY = 78;
export const REPAIR_TIMEOUT_MS = 150_000;
export const AD_LOAD_TIMEOUT_MS = 20_000;
/** Connection check before a repair is granted without an ad. */
export const ONLINE_CHECK_TIMEOUT_MS = 3_000;
