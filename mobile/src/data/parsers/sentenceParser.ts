/**
 * Strategy (Task 7, Task 14): how a sentence becomes items.
 *   serverParser   the FastAPI ML model (best), needs the network
 *   offlineParser  rule-based, on the phone, always asks the shopkeeper to check
 *   phoneParser    the app default (Phase 1): always the phone, never waits for the internet
 *   fallbackParser server first, the phone parser when the server cannot be reached (kept for tools and tests)
 */
import { parseSentence } from '@/data/api/client';
import { ApiError } from '@/domain/apiError';
import type { ParseResponse } from '@/domain/nlu';
import { parseOffline } from '@/domain/offline';
import { parseOnPhone } from '@/domain/offline/phone';

export interface SentenceParser {
  readonly name: string;
  /** `signal` cancels the work when the screen closes. */
  parse(text: string, signal?: AbortSignal): Promise<ParseResponse>;
}

export const serverParser: SentenceParser = {
  name: 'server',
  parse: (text, signal) => parseSentence(text, { signal }),
};

export const offlineParser: SentenceParser = {
  name: 'offline',
  async parse(text) {
    const res = parseOffline(text);
    // every item is "check this" so nothing a rule guessed reaches the bill silently
    return { ...res, items: res.items.map((i) => ({ ...i, needs_review: true })) };
  },
};

/** Phase 1: the app default. A bill line never waits for the network. */
export const phoneParser: SentenceParser = {
  name: 'phone',
  async parse(text) {
    return parseOnPhone(text);
  },
};

/** These mean "the server is not available right now", so the phone parser may answer instead. */
const FALLBACK_KINDS = new Set(['offline', 'timeout', 'server', 'rateLimited', 'badResponse']);

export type BreakerOptions = {
  /** In a row: this many failures open the breaker. */
  failureThreshold?: number;
  /** While open, the primary is not tried (the phone parser answers at once). */
  openMs?: number;
  now?: () => number;
};

/**
 * Task 18: simple circuit breaker. When the server failed 3 times in a row, stop waiting for it for 60 s
 * (each try can cost seconds of timeout) and answer from the phone. After that one request tries the server again.
 */
export function withFallback(primary: SentenceParser, fallback: SentenceParser, opts: BreakerOptions = {}): SentenceParser {
  const { failureThreshold = 3, openMs = 60_000, now = Date.now } = opts;
  let failures = 0;
  let openUntil = 0;

  return {
    name: `${primary.name}+${fallback.name}`,
    async parse(text, signal) {
      if (now() < openUntil) return fallback.parse(text, signal);
      try {
        const result = await primary.parse(text, signal);
        failures = 0;
        return result;
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err instanceof ApiError && FALLBACK_KINDS.has(err.kind)) {
          failures += 1;
          if (failures >= failureThreshold) openUntil = now() + openMs;
          return fallback.parse(text, signal);
        }
        throw err;
      }
    },
  };
}

export const fallbackParser = withFallback(serverParser, offlineParser);
