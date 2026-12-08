/**
 * What can go wrong when the app talks to the server (Task 13).
 * Each kind has a message for the shopkeeper in Roman Urdu, so a screen can show `error.userMessage`
 * and never "Parse failed: 500".
 */
export type ApiErrorKind =
  | 'offline'      // no internet / server not reachable
  | 'timeout'      // no answer in time
  | 'server'       // 5xx
  | 'auth'         // 401 / 403
  | 'rateLimited'  // 429
  | 'invalid'      // 4xx the app caused (bad text, too big)
  | 'badResponse'  // the answer is not the shape we expect
  | 'cancelled';   // the screen closed and cancelled the request

const MESSAGES: Record<ApiErrorKind, string> = {
  offline: 'Internet ya server se rabta nahi ho saka. Likh kar bill banayein.',
  timeout: 'Server ne waqt par jawab nahi diya. Dobara koshish karein.',
  server: 'Server mein masla hai. Thori der baad koshish karein.',
  auth: 'Server ne ijazat nahi di. App dobara install ya update karein.',
  rateLimited: 'Bohat zyada requests ho gayin. Thora ruk kar dobara koshish karein.',
  invalid: 'Ye jumla server ne qabool nahi kiya. Chhota kar ke dobara bolein.',
  badResponse: 'Server ka jawab samajh nahi aaya. App update karein.',
  cancelled: 'Request band kar di gayi.',
};

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  /** Seconds the server asked us to wait (429 / 503). */
  readonly retryAfterMs?: number;
  /** The request id we sent, so a server log line can be found. */
  readonly requestId?: string;

  constructor(kind: ApiErrorKind, opts: { status?: number; retryAfterMs?: number; requestId?: string; detail?: string } = {}) {
    super(opts.detail ? `${kind}: ${opts.detail}` : kind);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = opts.status;
    this.retryAfterMs = opts.retryAfterMs;
    this.requestId = opts.requestId;
  }

  get userMessage(): string {
    return MESSAGES[this.kind];
  }

  /** Worth trying again for a request that is safe to repeat. */
  get retryable(): boolean {
    return this.kind === 'offline' || this.kind === 'timeout' || this.kind === 'server' || this.kind === 'rateLimited';
  }
}

export function errorFromStatus(status: number, opts: { retryAfterMs?: number; requestId?: string } = {}): ApiError {
  if (status === 401 || status === 403) return new ApiError('auth', { status, ...opts });
  if (status === 429) return new ApiError('rateLimited', { status, ...opts });
  if (status >= 500) return new ApiError('server', { status, ...opts });
  return new ApiError('invalid', { status, ...opts });
}

/** Any thrown value -> text the shopkeeper can read. */
export function describeError(err: unknown): string {
  return err instanceof ApiError ? err.userMessage : err instanceof Error ? err.message : 'Koi masla aa gaya.';
}

/** "120" (seconds) or an HTTP date -> milliseconds, capped so a bad header cannot freeze the app. */
export function parseRetryAfter(value: string | null | undefined, nowMs: number = Date.now(), capMs = 10_000): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - nowMs;
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  return Math.min(ms, capMs);
}
