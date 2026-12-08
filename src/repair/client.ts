import { CLIENT_HEADER, REPAIR_TIMEOUT_MS, WORKER_URL } from '../config/aiRepair';
import { parseRepairResult } from './response';
import type { RepairResult } from './response';

export interface PageImage {
  kind: 'questions' | 'answerKey';
  /** Base64 JPEG. */
  image: string;
}

/** `busy`: temporary, on the service side or too slow. `network`: the connection failed. `failed`: anything else. */
export class RepairError extends Error {
  readonly code: 'busy' | 'network' | 'failed';

  constructor(code: RepairError['code']) {
    super(`Smart repair failed: ${code}`);
    this.name = 'RepairError';
    this.code = code;
  }
}

export async function requestRepair(
  pages: PageImage[],
  fetchImpl: typeof fetch = fetch,
  baseUrl: string = WORKER_URL,
): Promise<RepairResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), REPAIR_TIMEOUT_MS);
  try {
    let response: Response;
    let body: unknown;
    try {
      response = await fetchImpl(`${baseUrl}/repair`, {
        method: 'POST',
        headers: { ...CLIENT_HEADER, 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages }),
        signal: abort.signal,
      });
      body = await response.json().catch(() => null);
    } catch {
      // Our own timeout is not a lost connection.
      throw new RepairError(abort.signal.aborted ? 'busy' : 'network');
    }
    if (!response.ok) {
      const code = (body as { error?: unknown } | null)?.error;
      const busy = code === 'AI_TEMPORARILY_UNAVAILABLE' || code === 'RATE_LIMITED' || response.status === 429 || response.status >= 500;
      throw new RepairError(busy && code !== 'AI_FAILED' ? 'busy' : 'failed');
    }
    const result = parseRepairResult(body);
    if (!result) throw new RepairError('failed');
    return result;
  } finally {
    clearTimeout(timer);
  }
}
