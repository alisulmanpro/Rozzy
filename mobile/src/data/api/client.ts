/**
 * The Rozzy server client (Task 13). Settings (address) live here; sending lives in ./http.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

import type { ParseResponse } from '@/domain/nlu';

import { ApiError } from '@/domain/apiError';
import { request, type FetchLike } from './http';
import { healthSchema, parseResponseSchema } from './schemas';

export const STORAGE_KEY_API_URL = 'rozzy:server_address';

// Android emulator reaches host PC at 10.0.2.2; a real phone needs LAN IP (e.g. http://192.168.1.5:8000)
export const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8000';

/** Task 20: production AND staging are store builds: HTTPS only, and the server address cannot be changed. */
export const IS_PRODUCTION = ['production', 'staging'].includes(process.env.EXPO_PUBLIC_APP_ENV ?? '');

export let API_URL = DEFAULT_API_URL;

/**
 * Validates and normalizes a backend API URL.
 * Checks protocol, host, and removes trailing slashes. In production only https is allowed.
 */
export function normalizeAndValidateUrl(rawUrl: string, production: boolean = IS_PRODUCTION): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');

  if (!trimmed) {
    throw new Error('Server address cannot be empty.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Example: http://192.168.1.5:8000');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Server address must use http:// or https://');
  }

  if (production && parsed.protocol !== 'https:') {
    throw new Error('Production build: server address must use https://');
  }

  if (!parsed.hostname) {
    throw new Error('Server address must include a valid host or IP address.');
  }

  return trimmed;
}

/**
 * The active API base URL. In production it is always the built-in one; in dev it may be
 * changed in Settings and is read from AsyncStorage.
 */
export async function getApiUrl(): Promise<string> {
  if (IS_PRODUCTION) {
    API_URL = normalizeAndValidateUrl(DEFAULT_API_URL, true);
    return API_URL;
  }

  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_API_URL);
    if (saved && saved.trim()) {
      API_URL = normalizeAndValidateUrl(saved);
      return API_URL;
    }
  } catch {
    // Fall back to default if storage read or URL parse fails
  }

  API_URL = DEFAULT_API_URL;
  return API_URL;
}

/** Saves a customized server address after validation (dev builds only). */
export async function setApiUrl(newUrl: string): Promise<string> {
  if (IS_PRODUCTION) throw new Error('Production build: server address cannot be changed.');
  const validated = normalizeAndValidateUrl(newUrl);
  await AsyncStorage.setItem(STORAGE_KEY_API_URL, validated);
  API_URL = validated;
  return validated;
}

type Deps = { fetchImpl?: FetchLike; sleep?: (ms: number) => Promise<void>; random?: () => number };

/**
 * Asks the server's /health. 4 seconds, no retry (the Settings button should answer fast).
 * The timer is cleared on every path (it used to stay on after an error).
 */
export async function testApiConnection(
  targetUrl?: string,
  deps: Deps = {},
): Promise<{ ok: boolean; status?: string; model?: string; error?: string }> {
  try {
    const baseUrl = targetUrl ? normalizeAndValidateUrl(targetUrl) : await getApiUrl();
    const raw = await request({ url: `${baseUrl}/v1/health`, timeoutMs: 4000, requestId: randomUUID(), ...deps });
    const health = healthSchema.safeParse(raw);
    if (!health.success) throw new ApiError('badResponse', { detail: 'health' });
    return { ok: true, status: health.data.status, model: health.data.model };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.userMessage : err instanceof Error ? err.message : 'Server se rabta nahi ho saka' };
  }
}

/**
 * Sends the sentence to the NLU. Safe to repeat (the server only reads), so it retries twice with backoff.
 * Pass `signal` to cancel when the screen closes.
 */
export async function parseSentence(text: string, options: { signal?: AbortSignal } & Deps = {}): Promise<ParseResponse> {
  const baseUrl = await getApiUrl();
  const requestId = randomUUID();
  const common = { method: 'POST' as const, body: { text }, idempotent: true, retries: 2, requestId, ...options };

  let raw: unknown;
  try {
    raw = await request({ url: `${baseUrl}/v1/parse`, ...common });
  } catch (err) {
    // an older server only has /parse
    if (err instanceof ApiError && err.status === 404) raw = await request({ url: `${baseUrl}/parse`, ...common });
    else throw err;
  }

  const parsed = parseResponseSchema.safeParse(raw);
  if (!parsed.success) throw new ApiError('badResponse', { requestId, detail: parsed.error.issues[0]?.path.join('.') });
  return parsed.data;
}

/** Task 16: app events. One try, short timeout; the telemetry buffer retries later. */
export async function sendEvents(events: unknown[], deps: Deps = {}): Promise<void> {
  const baseUrl = await getApiUrl();
  await request({ url: `${baseUrl}/v1/events`, method: 'POST', body: { events }, timeoutMs: 5000, requestId: randomUUID(), ...deps });
}
