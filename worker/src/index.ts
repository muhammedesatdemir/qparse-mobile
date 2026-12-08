/**
 * QSlice Smart Repair proxy: `POST /repair`. Holds the OpenAI key, caps the cost of a request and
 * returns structured JSON. It stores nothing and never logs page content.
 */
import { UPSTREAM_TIMEOUT_MS, callOpenAi, readOutput } from './openai';
import { MAX_BODY_BYTES, checkBody } from './request';
import type { RepairPage } from './request';

export interface Env {
  OPENAI_API_KEY: string;
  /** Cloudflare rate limiting binding (see wrangler.toml). */
  RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const CLIENT_HEADER = 'X-App-Client';
const CLIENT_ID = 'qslice-mobile';

export type ErrorCode =
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'INVALID_REQUEST'
  | 'TOO_MANY_PAGES'
  | 'AI_TEMPORARILY_UNAVAILABLE'
  | 'AI_FAILED';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const failure = (error: ErrorCode, status: number): Response => json({ error }, status);

/** Asks the model. Rate limits, upstream failures and timeouts all look the same to the app. */
async function transcribe(apiKey: string, pages: RepairPage[], fetchImpl: typeof fetch): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await callOpenAi(apiKey, pages, fetchImpl, abort.signal);
    if (!upstream.ok) {
      // Status only: the upstream message may name the account and is of no use to the app.
      console.warn(`OpenAI responded ${upstream.status}`);
      const temporary = upstream.status === 429 || upstream.status >= 500;
      return temporary ? failure('AI_TEMPORARILY_UNAVAILABLE', 503) : failure('AI_FAILED', 502);
    }
    const result = readOutput(await upstream.json());
    return result ? json(result) : failure('AI_FAILED', 502);
  } catch (error) {
    // A malformed body is a failure of the answer; anything else here is the connection or the timeout.
    if (error instanceof SyntaxError && !abort.signal.aborted) return failure('AI_FAILED', 502);
    return failure('AI_TEMPORARILY_UNAVAILABLE', 503);
  } finally {
    clearTimeout(timer);
  }
}

export async function handleRequest(request: Request, env: Env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (new URL(request.url).pathname !== '/repair') return failure('NOT_FOUND', 404);
  if (request.method !== 'POST') return failure('METHOD_NOT_ALLOWED', 405);
  // Not a secret: it only turns away casual traffic. The rate limit and the OpenAI budget cap the cost.
  if (request.headers.get(CLIENT_HEADER) !== CLIENT_ID) return failure('FORBIDDEN', 403);
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') return failure('INVALID_REQUEST', 415);

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await env.RATE_LIMITER.limit({ key: ip })).success) return failure('RATE_LIMITED', 429);

  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) return failure('INVALID_REQUEST', 413);
  let body: unknown;
  try {
    // The header can be absent or wrong, so the received bytes are measured too.
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX_BODY_BYTES) return failure('INVALID_REQUEST', 413);
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return failure('INVALID_REQUEST', 400);
  }
  const checked = checkBody(body);
  if (!checked.ok) return failure(checked.error, 400);
  return transcribe(env.OPENAI_API_KEY, checked.pages, fetchImpl);
}

export default {
  // Nothing internal ever reaches the client, not even for an unforeseen exception.
  fetch: (request: Request, env: Env): Promise<Response> =>
    handleRequest(request, env).catch(() => failure('AI_TEMPORARILY_UNAVAILABLE', 503)),
};
