/**
 * Strategy (Task 7, Task 14): how a sentence becomes items.
 *   serverParser   the FastAPI ML model (best), needs the network
 *   offlineParser  rule-based, on the phone, always asks the shopkeeper to check
 *   fallbackParser the app default: server first, the phone parser when the server cannot be reached
 */
import { parseSentence } from '@/data/api/client';
import { ApiError } from '@/domain/apiError';
import type { ParseResponse } from '@/domain/nlu';
import { parseOffline } from '@/domain/offline';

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

/** These mean "the server is not available right now", so the phone parser may answer instead. */
const FALLBACK_KINDS = new Set(['offline', 'timeout', 'server', 'rateLimited', 'badResponse']);

export function withFallback(primary: SentenceParser, fallback: SentenceParser): SentenceParser {
  return {
    name: `${primary.name}+${fallback.name}`,
    async parse(text, signal) {
      try {
        return await primary.parse(text, signal);
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err instanceof ApiError && FALLBACK_KINDS.has(err.kind)) return fallback.parse(text, signal);
        throw err;
      }
    },
  };
}

export const fallbackParser = withFallback(serverParser, offlineParser);
