import { ONLINE_CHECK_TIMEOUT_MS, WORKER_URL } from '../config/aiRepair';

/**
 * Whether the repair service can be reached. An empty `HEAD` request: no user content is sent, and any HTTP
 * answer (also an error status) proves the connection.
 */
export async function isOnline(fetchImpl: typeof fetch = fetch, url: string = `${WORKER_URL}/repair`): Promise<boolean> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The race keeps the time limit even if a fetch implementation is slow to honour the abort.
  const expired = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      abort.abort();
      resolve(false);
    }, ONLINE_CHECK_TIMEOUT_MS);
  });
  try {
    const answered = fetchImpl(url, { method: 'HEAD', cache: 'no-store', signal: abort.signal }).then(
      () => true,
      () => false,
    );
    return await Promise.race([answered, expired]);
  } finally {
    clearTimeout(timer);
  }
}
