/**
 * Task 20: remote feature flags. The server (GET /v1/config, set with ROZZY_FLAGS) can switch a feature off
 * for everyone without a new app version: the "kill switch". No server, no flags: safe defaults are used.
 * The last answer is kept on the phone, so a flag also works offline.
 *   sync      cloud backup. Off = the app stops syncing, local data is untouched.
 *   voice_v2  reserved for the next voice engine. Off by default.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import { getApiUrl } from '@/data/api/client';
import { request } from '@/data/api/http';

export const FLAG_DEFAULTS = { sync: true, voice_v2: false } as const;
export type FlagName = keyof typeof FLAG_DEFAULTS;

const STORAGE_KEY = 'rozzy:feature-flags';
const configSchema = z.object({ flags: z.record(z.string(), z.boolean()) });

let current: Record<FlagName, boolean> = { ...FLAG_DEFAULTS };

/** Only known flags, only booleans: anything else the server sends is ignored. */
export function mergeFlags(remote: Record<string, unknown>): Record<FlagName, boolean> {
  const out = { ...FLAG_DEFAULTS } as Record<FlagName, boolean>;
  for (const name of Object.keys(FLAG_DEFAULTS) as FlagName[]) {
    if (typeof remote[name] === 'boolean') out[name] = remote[name];
  }
  return out;
}

export function isEnabled(name: FlagName): boolean {
  return current[name];
}

/** Reads the last saved answer (at app start, before the network answers). */
export async function loadFlags(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved) current = mergeFlags(JSON.parse(saved));
  } catch {
    // broken cache: keep the defaults
  }
}

/** Asks the server. Never throws: on any problem the flags stay as they were. */
export async function refreshFlags(): Promise<void> {
  try {
    const base = await getApiUrl();
    const raw = await request({ url: `${base}/v1/config`, timeoutMs: 4000, requestId: randomUUID() });
    const parsed = configSchema.safeParse(raw);
    if (!parsed.success) return;
    current = mergeFlags(parsed.data.flags);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // offline or the server is away
  }
}

/** For tests. */
export function resetFlags(): void {
  current = { ...FLAG_DEFAULTS };
}
