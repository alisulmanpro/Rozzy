/**
 * Task 13: timeout, offline, bad JSON, 500, 429 (+ retry, cancel, response shape).
 * A fake fetch stands in for the network.
 */
import { ApiError, describeError, parseRetryAfter } from '@/domain/apiError';
import { backoffMs, request, type FetchLike } from '@/data/api/http';
import { parseSentence, testApiConnection, normalizeAndValidateUrl } from '@/data/api/client';
import { isOnline } from '@/shared/hooks/useOnline';

const ok = (body: unknown) => ({ ok: true, status: 200, headers: new Headers(), json: async () => body }) as unknown as Response;
const fail = (status: number, headers: Record<string, string> = {}) =>
  ({ ok: false, status, headers: new Headers(headers), json: async () => ({}) }) as unknown as Response;
const noSleep = jest.fn(async () => {});

const goodParse = {
  text: 'do kilo ata 40 rupee',
  language_guess: 'Roman_Urdu',
  language_confidence: 0.9,
  needs_review: false,
  items: [
    {
      product: 'ata', surface: 'ata', qty: 2, unit: 'kg', price: 40, price_type: 'per_unit', price_per: 'kg',
      qty_base: { value: 2, unit: 'kg' }, unit_price: { value: 40, per: 'kg' }, line_total: 80, confidence: 1, needs_review: false,
    },
  ],
};

async function kind(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'resolved';
  } catch (e) {
    return e instanceof ApiError ? e.kind : `other:${String(e)}`;
  }
}

beforeEach(() => noSleep.mockClear());

describe('request()', () => {
  it('returns the JSON on 200', async () => {
    const fetchImpl: FetchLike = jest.fn(async () => ok({ a: 1 }));
    await expect(request({ url: 'http://x/a', fetchImpl })).resolves.toEqual({ a: 1 });
  });

  it('offline: a failed fetch is "offline", not a crash', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new TypeError('Network request failed');
    };
    expect(await kind(request({ url: 'http://x', fetchImpl }))).toBe('offline');
  });

  it('timeout: no answer in time', async () => {
    jest.useFakeTimers();
    const fetchImpl: FetchLike = (_u, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    const result = kind(request({ url: 'http://x', fetchImpl, timeoutMs: 1000 }));
    await jest.advanceTimersByTimeAsync(1001);
    expect(await result).toBe('timeout');
    jest.useRealTimers();
  });

  it('bad JSON: "badResponse"', async () => {
    const fetchImpl: FetchLike = async () =>
      ({ ok: true, status: 200, headers: new Headers(), json: async () => { throw new SyntaxError('x'); } }) as unknown as Response;
    expect(await kind(request({ url: 'http://x', fetchImpl }))).toBe('badResponse');
  });

  it.each([
    [500, 'server'], [503, 'server'], [401, 'auth'], [403, 'auth'], [429, 'rateLimited'], [413, 'invalid'], [422, 'invalid'],
  ])('HTTP %i is "%s"', async (status, expected) => {
    const fetchImpl: FetchLike = async () => fail(status);
    expect(await kind(request({ url: 'http://x', fetchImpl }))).toBe(expected);
  });

  it('retries a safe request on 500 and succeeds', async () => {
    const fetchImpl = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>()
      .mockResolvedValueOnce(fail(500)).mockResolvedValueOnce(fail(502)).mockResolvedValueOnce(ok({ fine: true }));
    await expect(request({ url: 'http://x', fetchImpl, retries: 2, sleep: noSleep, random: () => 0 })).resolves.toEqual({ fine: true });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(noSleep.mock.calls.map((c: unknown[]) => c[0])).toEqual([300, 600]);   // backoff doubles
  });

  it('gives up after the retries and reports the last error', async () => {
    const fetchImpl = jest.fn(async () => fail(500));
    expect(await kind(request({ url: 'http://x', fetchImpl, retries: 1, sleep: noSleep }))).toBe('server');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not retry a request that is not safe to repeat, or a 4xx', async () => {
    const f1 = jest.fn(async () => fail(500));
    await kind(request({ url: 'http://x', fetchImpl: f1, retries: 3, idempotent: false, sleep: noSleep }));
    expect(f1).toHaveBeenCalledTimes(1);

    const f2 = jest.fn(async () => fail(422));
    await kind(request({ url: 'http://x', fetchImpl: f2, retries: 3, sleep: noSleep }));
    expect(f2).toHaveBeenCalledTimes(1);
  });

  it('429 with Retry-After: waits what the server asked, not the backoff', async () => {
    const fetchImpl = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>()
      .mockResolvedValueOnce(fail(429, { 'retry-after': '3' })).mockResolvedValueOnce(ok({ fine: true }));
    await request({ url: 'http://x', fetchImpl, retries: 1, sleep: noSleep });
    expect(noSleep).toHaveBeenCalledWith(3000);
  });

  it('503 with Retry-After is obeyed too, capped at 10 s', async () => {
    const fetchImpl = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>()
      .mockResolvedValueOnce(fail(503, { 'retry-after': '3600' })).mockResolvedValueOnce(ok({}));
    await request({ url: 'http://x', fetchImpl, retries: 1, sleep: noSleep });
    expect(noSleep).toHaveBeenCalledWith(10_000);
  });

  it('cancel: closing the screen aborts the request and stops retries', async () => {
    const controller = new AbortController();
    const fetchImpl: FetchLike = (_u, init) =>
      new Promise((_r, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('a'), { name: 'AbortError' }))));
    const result = kind(request({ url: 'http://x', fetchImpl, signal: controller.signal, retries: 3, sleep: noSleep }));
    controller.abort();
    expect(await result).toBe('cancelled');
    expect(noSleep).not.toHaveBeenCalled();
  });

  it('sends the request id and clears its timer on failure', async () => {
    jest.useFakeTimers();
    const fetchImpl = jest.fn(async (_u: string, _i: RequestInit) => fail(500));
    await kind(request({ url: 'http://x', fetchImpl, requestId: 'r-1' }));
    expect((fetchImpl.mock.calls[0][1].headers as Record<string, string>)['X-Request-ID']).toBe('r-1');
    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });
});

describe('helpers', () => {
  it('parseRetryAfter reads seconds and dates, ignores junk', () => {
    expect(parseRetryAfter('2')).toBe(2000);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:05 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'))).toBe(5000);
    expect(parseRetryAfter('soon')).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
  });

  it('backoff grows', () => {
    expect([0, 1, 2].map((n) => backoffMs(n, () => 0))).toEqual([300, 600, 1200]);
  });

  it('every error kind has a message for the shopkeeper', () => {
    for (const k of ['offline', 'timeout', 'server', 'auth', 'rateLimited', 'invalid', 'badResponse', 'cancelled'] as const) {
      expect(describeError(new ApiError(k)).length).toBeGreaterThan(10);
    }
  });

  it('isOnline: no network beats everything; unknown stays unknown', () => {
    expect(isOnline(false, true)).toBe(false);
    expect(isOnline(true, true)).toBe(true);
    expect(isOnline(true, false)).toBe(false);
    expect(isOnline(undefined, null)).toBeNull();
  });
});

describe('parseSentence / testApiConnection', () => {
  it('returns a checked response', async () => {
    const fetchImpl = jest.fn(async (..._a: Parameters<FetchLike>) => ok(goodParse));
    const r = await parseSentence('do kilo ata 40 rupee', { fetchImpl, sleep: noSleep });
    expect(r.items[0].product).toBe('ata');
    expect(fetchImpl.mock.calls[0][0]).toMatch(/\/v1\/parse$/);
  });

  it('a wrong shape is "badResponse", not a crash later', async () => {
    const fetchImpl = async () => ok({ items: 'nope' });
    expect(await kind(parseSentence('x', { fetchImpl, sleep: noSleep }))).toBe('badResponse');
    const missingField = async () => ok({ ...goodParse, items: [{ product: 'ata' }] });
    expect(await kind(parseSentence('x', { fetchImpl: missingField, sleep: noSleep }))).toBe('badResponse');
  });

  it('falls back to /parse on an older server', async () => {
    const fetchImpl = jest.fn(async (url: string) => (url.endsWith('/v1/parse') ? fail(404) : ok(goodParse)));
    await parseSentence('x', { fetchImpl, sleep: noSleep });
    expect(fetchImpl.mock.calls.map((c) => c[0].replace(/^.*:8000/, ''))).toEqual(['/v1/parse', '/parse']);
  });

  it('offline: a clear message and no crash', async () => {
    const fetchImpl = async () => {
      throw new TypeError('Network request failed');
    };
    const err = await parseSentence('x', { fetchImpl, sleep: noSleep }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).kind).toBe('offline');
    expect(describeError(err)).toMatch(/Internet/);
  });

  it('testApiConnection reports ok and errors as data, never throws', async () => {
    const good = await testApiConnection('http://192.168.1.5:8000', { fetchImpl: async () => ok({ status: 'ok', model: 'm.joblib' }) });
    expect(good).toEqual({ ok: true, status: 'ok', model: 'm.joblib' });
    const bad = await testApiConnection('http://192.168.1.5:8000', { fetchImpl: async () => fail(500), sleep: noSleep });
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/Server/);
  });

  it('production only accepts https', () => {
    expect(() => normalizeAndValidateUrl('http://api.example.com', true)).toThrow(/https/);
    expect(normalizeAndValidateUrl('https://api.example.com/', true)).toBe('https://api.example.com');
    expect(normalizeAndValidateUrl('http://192.168.1.5:8000', false)).toBe('http://192.168.1.5:8000');
  });
});
