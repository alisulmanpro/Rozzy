/**
 * One place that sends requests (Task 13): timeout, cancel, retry with backoff, typed errors.
 * Pure of React and of the app's settings, so it is tested with a fake `fetch` (tests/apiHttp.test.ts).
 */
import { ApiError, errorFromStatus, parseRetryAfter } from '@/domain/apiError';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type RequestOptions = {
  url: string;
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  /** Give up on one attempt after this long. */
  timeoutMs?: number;
  /** The caller (a screen) cancels with this; no retry after it fires. */
  signal?: AbortSignal;
  /** Extra tries after the first. Only used when `idempotent` (repeating it changes nothing on the server). */
  retries?: number;
  idempotent?: boolean;
  requestId?: string;
  /** The shop token for /v1/sync (Task 17). Sent as `Authorization: Bearer ...`. */
  bearer?: string;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

export const DEFAULT_TIMEOUT_MS = 8000;
export const BACKOFF_BASE_MS = 300;

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 300 ms, 600 ms, 1200 ms ... with up to 25% random spread so many phones do not retry together. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  return Math.round(BACKOFF_BASE_MS * 2 ** attempt * (1 + random() * 0.25));
}

async function attemptOnce(o: RequestOptions): Promise<unknown> {
  const fetchImpl = o.fetchImpl ?? (fetch as FetchLike);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, o.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  o.signal?.addEventListener('abort', onCallerAbort);

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    if (o.requestId) headers['X-Request-ID'] = o.requestId;
    if (o.bearer) headers.Authorization = `Bearer ${o.bearer}`;

    let res: Response;
    try {
      res = await fetchImpl(o.url, {
        method: o.method ?? 'GET',
        headers,
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
        signal: controller.signal,
      });
    } catch (err) {
      if (o.signal?.aborted) throw new ApiError('cancelled', { requestId: o.requestId });
      if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
        throw new ApiError('timeout', { requestId: o.requestId });
      }
      throw new ApiError('offline', { requestId: o.requestId, detail: err instanceof Error ? err.message : undefined });
    }

    if (!res.ok) {
      throw errorFromStatus(res.status, {
        retryAfterMs: parseRetryAfter(res.headers?.get?.('retry-after')),
        requestId: o.requestId,
      });
    }

    if (res.status === 204) return null;
    try {
      return await res.json();
    } catch {
      throw new ApiError('badResponse', { status: res.status, requestId: o.requestId, detail: 'not JSON' });
    }
  } finally {
    clearTimeout(timer); // also when the request failed (it used to be left running)
    o.signal?.removeEventListener('abort', onCallerAbort);
  }
}

/** Sends a request. Resolves with the parsed JSON, or rejects with an ApiError. */
export async function request(o: RequestOptions): Promise<unknown> {
  const sleep = o.sleep ?? realSleep;
  const maxRetries = o.idempotent === false ? 0 : (o.retries ?? 0);

  for (let attempt = 0; ; attempt += 1) {
    if (o.signal?.aborted) throw new ApiError('cancelled', { requestId: o.requestId });
    try {
      return await attemptOnce(o);
    } catch (err) {
      const apiError = err instanceof ApiError ? err : new ApiError('offline');
      if (!apiError.retryable || attempt >= maxRetries) throw apiError;
      // the server said how long to wait (429 / 503): obey, else back off
      await sleep(apiError.retryAfterMs ?? backoffMs(attempt, o.random));
    }
  }
}
