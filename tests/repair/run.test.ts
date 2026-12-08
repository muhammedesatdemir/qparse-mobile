import { describe, expect, it, vi } from 'vitest';
import { localDay } from '../../src/repair/access';
import { requestRepair } from '../../src/repair/client';
import { pickRepairPages } from '../../src/repair/pages';
import { runSmartRepair } from '../../src/repair/run';
import type { AdOutcome, RepairDeps } from '../../src/repair/run';
import type { RepairAccessState } from '../../src/storage/repairs';

const URL = 'https://worker.invalid';
const PAGES = [{ kind: 'questions' as const, image: '/9j/AA' }];
const GOOD = { questions: [], answerKey: [{ number: 1, answer: 'A', cancelled: false }] };

const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
const offline = (async () => {
  throw new TypeError('Network request failed');
}) as typeof fetch;
const busy = reply({ error: 'AI_TEMPORARILY_UNAVAILABLE' }, 503);

const FRESH: RepairAccessState = { freeSmartRepairUsed: false, smartRepairCredits: 0, lastFallbackDay: null };
const USED: RepairAccessState = { ...FRESH, freeSmartRepairUsed: true };

function setup(initial: RepairAccessState, fetchImpl: typeof fetch = reply(GOOD), ad: AdOutcome = 'earned') {
  const store = { state: initial };
  const showAd = vi.fn(async () => ad);
  const apply = vi.fn(async () => 1);
  const deps: RepairDeps = {
    today: '2026-01-02',
    readAccess: async () => store.state,
    writeAccess: async (state) => {
      store.state = state;
    },
    showAd,
    renderPages: async () => PAGES,
    request: (pages) => requestRepair(pages, fetchImpl, URL),
    apply,
    onStage: () => undefined,
  };
  return { deps, store, showAd, apply };
}

describe('requestRepair', () => {
  it('posts the pages with the client header', async () => {
    const spy = vi.fn(reply(GOOD));
    await requestRepair(PAGES, spy as typeof fetch, URL);
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe(`${URL}/repair`);
    expect(init?.headers).toMatchObject({ 'X-App-Client': 'qslice-mobile' });
    expect(JSON.parse(String(init?.body))).toEqual({ pages: PAGES });
  });

  it.each([
    ['busy', busy],
    ['busy', reply({ error: 'RATE_LIMITED' }, 429)],
    ['busy', reply('gateway', 502)],
    ['network', offline],
    ['failed', reply({ error: 'AI_FAILED' }, 502)],
    ['failed', reply({ error: 'INVALID_REQUEST' }, 400)],
    ['failed', reply({ questions: [], answerKey: [] })],
  ])('reports %s', async (code, fetchImpl) => {
    await expect(requestRepair(PAGES, fetchImpl, URL)).rejects.toMatchObject({ code });
  });
});

describe('runSmartRepair', () => {
  it('runs the first repair without an ad and marks it used only on success', async () => {
    const { deps, store, showAd } = setup(FRESH);
    expect(await runSmartRepair(deps)).toEqual({ status: 'done', changed: 1 });
    expect(showAd).not.toHaveBeenCalled();
    expect(store.state.freeSmartRepairUsed).toBe(true);
  });

  it.each([
    ['429 / busy', busy],
    ['a network error', offline],
  ])('keeps the free right on %s', async (_name, fetchImpl) => {
    const { deps, store, apply } = setup(FRESH, fetchImpl);
    expect(await runSmartRepair(deps)).toEqual({ status: 'busy' });
    expect(store.state).toEqual(FRESH);
    expect(apply).not.toHaveBeenCalled();
  });

  it('keeps the credit earned from an ad when the service is busy, and reuses it without a new ad', async () => {
    const first = setup(USED, busy);
    await runSmartRepair(first.deps);
    expect(first.store.state.smartRepairCredits).toBe(1);

    const second = setup(first.store.state);
    expect(await runSmartRepair(second.deps)).toMatchObject({ status: 'done' });
    expect(second.showAd).not.toHaveBeenCalled();
    expect(second.store.state.smartRepairCredits).toBe(0);
  });

  it('keeps the right when writing the result fails', async () => {
    const { deps, store } = setup(FRESH);
    vi.spyOn(console, 'warn').mockImplementationOnce(() => undefined);
    deps.apply = async () => {
      throw new Error('disk full');
    };
    expect(await runSmartRepair(deps)).toEqual({ status: 'failed' });
    expect(store.state).toEqual(FRESH);
  });

  it('does nothing when the ad is closed early', async () => {
    const { deps, store, apply } = setup(USED, reply(GOOD), 'dismissed');
    expect(await runSmartRepair(deps)).toEqual({ status: 'ad-dismissed' });
    expect(store.state).toEqual(USED);
    expect(apply).not.toHaveBeenCalled();
  });

  it('grants one fallback a day when no ad can be loaded', async () => {
    const { deps, store } = setup(USED, reply(GOOD), 'unavailable');
    expect(await runSmartRepair(deps)).toMatchObject({ status: 'done' });
    expect(store.state.lastFallbackDay).toBe('2026-01-02');
    expect(await runSmartRepair(deps)).toEqual({ status: 'no-ad' });
    expect(await runSmartRepair({ ...deps, today: '2026-01-03' })).toMatchObject({ status: 'done' });
  });

  it('keeps the daily fallback when the repair fails', async () => {
    const { deps, store } = setup(USED, offline, 'unavailable');
    await runSmartRepair(deps);
    expect(store.state.lastFallbackDay).toBeNull();
  });
});

describe('helpers', () => {
  const pagesOf = (scope: ReturnType<typeof pickRepairPages>) => scope.picks.map((p) => p.page);
  const range = (to: number) => Array.from({ length: to }, (_, i) => i + 1);

  it('sends everything in one turn when it fits in six pages', () => {
    expect(pickRepairPages({ questions: [1, 2], answerKey: [3] })).toEqual({
      picks: [
        { page: 1, kind: 'questions' },
        { page: 2, kind: 'questions' },
        { page: 3, kind: 'answerKey' },
      ],
      questionPages: [1, 2],
      nextPages: 0,
      uncoveredPages: 0,
    });
    // A key printed under the last questions is not sent twice.
    expect(pickRepairPages({ questions: [1, 2], answerKey: [2] }).picks).toHaveLength(2);
  });

  it('splits a long booklet into two turns with the key each time', () => {
    const source = { questions: range(7), answerKey: [8] };
    const first = pickRepairPages(source);
    expect(pagesOf(first)).toEqual([1, 2, 3, 4, 5, 8]);
    expect(first).toMatchObject({ questionPages: [1, 2, 3, 4, 5], nextPages: 2, uncoveredPages: 0 });
    const second = pickRepairPages(source, first.questionPages, 1);
    expect(pagesOf(second)).toEqual([6, 7, 8]);
    expect(second).toMatchObject({ questionPages: [6, 7], nextPages: 0, uncoveredPages: 0 });
  });

  it('covers a page shared with the key once its turn has come', () => {
    const source = { questions: range(8), answerKey: [8] };
    const first = pickRepairPages(source);
    expect(first.picks.at(-1)).toEqual({ page: 8, kind: 'answerKey' });
    expect(first).toMatchObject({ questionPages: [1, 2, 3, 4, 5], nextPages: 3 });
    const second = pickRepairPages(source, first.questionPages, 1);
    expect(pagesOf(second)).toEqual([6, 7, 8]);
    expect(second.questionPages).toEqual([6, 7, 8]);
  });

  it('tells what two turns cannot reach', () => {
    const source = { questions: range(14), answerKey: [15] };
    expect(pickRepairPages(source)).toMatchObject({ nextPages: 5, uncoveredPages: 4 });
    expect(pickRepairPages(source, range(5), 1)).toMatchObject({ questionPages: [6, 7, 8, 9, 10], nextPages: 0, uncoveredPages: 4 });
  });

  it('uses all six slots without a key', () => {
    expect(pickRepairPages({ questions: range(7), answerKey: [] })).toMatchObject({ questionPages: range(6), nextPages: 1 });
  });

  it('formats the local day', () => {
    expect(localDay(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02');
  });
});
