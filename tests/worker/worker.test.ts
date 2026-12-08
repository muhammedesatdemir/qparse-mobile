import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { handleRequest } from '../../worker/src/index';
import type { Env } from '../../worker/src/index';
import { MAX_OUTPUT_TOKENS, UPSTREAM_TIMEOUT_MS } from '../../worker/src/openai';
import { MAX_BODY_BYTES, MAX_PAGES } from '../../worker/src/request';
import { REPAIR_SCHEMA } from '../../worker/src/schema';
import { MAX_REPAIR_PAGES, REWARDED_AD_UNIT_ID, WORKER_URL, isWorkerConfigured } from '../../src/config/aiRepair';

const page = { kind: 'questions', image: '/9j/4AAQ' };
const env = (allowed = true): Env => ({ OPENAI_API_KEY: 'test-key', RATE_LIMITER: { limit: async () => ({ success: allowed }) } });

const APP_HEADERS = { 'X-App-Client': 'qslice-mobile', 'Content-Type': 'application/json' };

const request = (body: unknown = { pages: [page] }, headers: Record<string, string> = APP_HEADERS, path = '/repair') =>
  new Request(`https://worker.invalid${path}`, { method: 'POST', headers, body: JSON.stringify(body) });

const answer = { questions: [], answerKey: [{ number: 1, answer: 'C', cancelled: false }] };
const completed = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] };
const openAi = (body: unknown, status = 200) => vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

async function call(req: Request, upstream = openAi(completed), environment = env()) {
  const response = await handleRequest(req, environment, upstream as unknown as typeof fetch);
  return { status: response.status, body: (await response.json()) as unknown, upstream };
}

/** Strict Structured Outputs: every object closes its property list and requires all of it. */
function assertStrict(node: unknown): void {
  if (typeof node !== 'object' || node === null) return;
  const schema = node as { type?: unknown; properties?: object; required?: string[]; additionalProperties?: boolean };
  if (schema.type === 'object') {
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(Object.keys(schema.properties ?? {}));
  }
  Object.values(node).forEach(assertStrict);
}

describe('schema', () => {
  it('satisfies strict mode', () => assertStrict(REPAIR_SCHEMA));
});

describe('POST /repair', () => {
  it('sends the images with a strict schema and returns the parsed JSON', async () => {
    const { status, body, upstream } = await call(request());
    expect(status).toBe(200);
    expect(body).toEqual(answer);

    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-key' });
    const sent = JSON.parse(String(init?.body));
    expect(sent.max_output_tokens).toBe(MAX_OUTPUT_TOKENS);
    expect(sent).toMatchObject({ model: 'gpt-6-luna', store: false, text: { format: { type: 'json_schema', strict: true } } });
    expect(sent.input[0].content[1]).toMatchObject({ type: 'input_image', image_url: 'data:image/jpeg;base64,/9j/4AAQ' });
  });

  it.each([
    [429, 503, 'AI_TEMPORARILY_UNAVAILABLE'],
    [500, 503, 'AI_TEMPORARILY_UNAVAILABLE'],
    [503, 503, 'AI_TEMPORARILY_UNAVAILABLE'],
    [401, 502, 'AI_FAILED'],
  ])('hides the upstream %i error', async (upstreamStatus, status, error) => {
    vi.spyOn(console, 'warn').mockImplementationOnce(() => undefined);
    const result = await call(request(), openAi({ error: { message: 'secret account detail' } }, upstreamStatus));
    expect(result.status).toBe(status);
    expect(result.body).toEqual({ error });
  });

  it('treats an unreachable upstream as temporary', async () => {
    const down = vi.fn(async () => {
      throw new Error('offline');
    });
    expect((await call(request(), down as never)).body).toEqual({ error: 'AI_TEMPORARILY_UNAVAILABLE' });
  });

  it('gives up after 45 seconds and reports it as temporary', async () => {
    vi.useFakeTimers();
    try {
      const hanging = vi.fn(
        (_url: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      );
      const pending = call(request(), hanging);
      await vi.advanceTimersByTimeAsync(UPSTREAM_TIMEOUT_MS);
      const result = await pending;
      expect([result.status, result.body]).toEqual([503, { error: 'AI_TEMPORARILY_UNAVAILABLE' }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses a body over 4.5 MB with 413', async () => {
    const result = await call(request({ pages: [page], padding: 'x'.repeat(MAX_BODY_BYTES) }));
    expect(result.status).toBe(413);
    expect(result.upstream).not.toHaveBeenCalled();
  });

  it('rejects truncated or malformed model output', async () => {
    expect((await call(request(), openAi({ ...completed, status: 'incomplete' }))).body).toEqual({ error: 'AI_FAILED' });
    const garbled = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"questions":' }] }] };
    expect((await call(request(), openAi(garbled))).body).toEqual({ error: 'AI_FAILED' });
  });

  it.each([
    ['too many pages', request({ pages: Array(MAX_PAGES + 1).fill(page) }), 400, 'TOO_MANY_PAGES'],
    ['no pages', request({ pages: [] }), 400, 'INVALID_REQUEST'],
    ['a non-JPEG image', request({ pages: [{ ...page, image: 'iVBORw0KGgo' }] }), 400, 'INVALID_REQUEST'],
    ['an unknown page kind', request({ pages: [{ ...page, kind: 'x' }] }), 400, 'INVALID_REQUEST'],
    ['a missing client header', request(undefined, { 'Content-Type': 'application/json' }), 403, 'FORBIDDEN'],
    ['a non-JSON content type', request(undefined, { ...APP_HEADERS, 'Content-Type': 'text/plain' }), 415, 'INVALID_REQUEST'],
    ['another path', request(undefined, undefined, '/other'), 404, 'NOT_FOUND'],
  ])('refuses %s without calling OpenAI', async (_name, req, status, error) => {
    const result = await call(req);
    expect([result.status, result.body]).toEqual([status, { error }]);
    expect(result.upstream).not.toHaveBeenCalled();
  });

  it('rate limits per IP before reading the body', async () => {
    const result = await call(request(), openAi(completed), env(false));
    expect([result.status, result.body]).toEqual([429, { error: 'RATE_LIMITED' }]);
    expect(result.upstream).not.toHaveBeenCalled();
  });
});

describe('configuration', () => {
  const root = join(__dirname, '../..');

  it('only ever talks to the Worker over https', () => {
    expect(isWorkerConfigured(WORKER_URL)).toBe(true);
    expect(isWorkerConfigured('http://insecure.invalid')).toBe(false);
  });

  it('keeps app and Worker page limits equal', () => expect(MAX_REPAIR_PAGES).toBe(MAX_PAGES));

  it('declares the AdMob app of the same account as the ad unit', () => {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) as { expo: { plugins: unknown[] } };
    const ads = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'react-native-google-mobile-ads') as [string, { androidAppId: string }];
    expect(ads[1].androidAppId.split('~')[0]).toBe(REWARDED_AD_UNIT_ID.split('/')[0]);
    expect(readFileSync(join(root, 'website/public/app-ads.txt'), 'utf8').trim()).toBe(
      'google.com, pub-8744463413836415, DIRECT, f08c47fec0942fa0',
    );
  });
});
