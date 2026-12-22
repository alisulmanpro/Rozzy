/**
 * Task 17: "Cloud backup" as the app uses it: turn on, join with a code, sync now, turn off.
 * The shop token (the key to the shop's cloud copy) lives in secure storage, never in SQLite.
 */
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';

import { getApiUrl } from '@/data/api/client';
import { request } from '@/data/api/http';
import { getDatabase } from '@/data/db/database';
import { isEnabled } from '@/data/featureFlags';
import { adoptSyncedShop, getActiveShop } from '@/data/repositories/shopRepository';
import { ApiError } from '@/domain/apiError';

import { pendingCount, readSettings, startSyncing, stopSyncing, syncNow, type SyncApi } from './engine';

const TOKEN_KEY = 'rozzy_shop_token';

// Temporarily paused until Google account isolation is complete.
const CLOUD_ACCOUNT_ISOLATION_READY: boolean = false;

function requireCloudAccess(): void {
  if (!CLOUD_ACCOUNT_ISOLATION_READY) {
    throw new Error(
      'Cloud backup is temporarily unavailable.'
    );
  }
}

const recordSchema = z.object({ seq: z.number(), entity: z.string(), id: z.string(), updated_at: z.string(), data: z.record(z.string(), z.unknown()) });
const pullSchema = z.object({ records: z.array(recordSchema), next: z.number(), more: z.boolean() });

export type CloudStatus = {
  enabled: boolean;
  lastSync: string | null;
  pending: number;
  /** "<shop id>.<token>": typed on a second phone to join this shop. Treat it like a password. */
  code: string | null;
};

async function call(path: string, method: 'GET' | 'POST' | 'DELETE', bearer?: string, body?: unknown) {
  const base = await getApiUrl();
  return request({ url: `${base}/v1${path}`, method, bearer, body, requestId: randomUUID(), timeoutMs: 15_000, idempotent: method !== 'POST', retries: 2 });
}

export const syncApi: SyncApi = {
  async push(token, records) {
    return z.object({ stored: z.number(), ignored: z.number() }).parse(await call('/sync/push', 'POST', token, { records }));
  },
  async pull(token, since, limit) {
    const raw = await call(`/sync/pull?since=${since}&limit=${limit}`, 'GET', token);
    const parsed = pullSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError('badResponse', { detail: 'sync pull' });
    return parsed.data as Awaited<ReturnType<SyncApi['pull']>>;
  },
};

/** 2 letters/digits, starting with a letter (so it never looks like a number): the second phone's bill-number prefix. */
function newDeviceCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const chars = letters + '23456789';
  const bytes = randomUUID().replace(/-/g, '');
  const pick = (hex: string, set: string) => set[parseInt(hex, 16) % set.length];
  return pick(bytes.slice(0, 2), letters) + pick(bytes.slice(2, 4), chars);
}

/** One scrubbed sample for retraining. Needs cloud backup (the shop token) and the shopkeeper's consent; never throws. */
export async function sendTrainingSample(sample: { text: string; final_items: unknown[] }): Promise<void> {
  try {
    if (!CLOUD_ACCOUNT_ISOLATION_READY) return;
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (token) await call('/training/samples', 'POST', token, sample);
  } catch {
    // a lost sample is fine
  }
}

export const cloud = {
  async status(): Promise<CloudStatus> {
    if (!CLOUD_ACCOUNT_ISOLATION_READY) {
      return {
        enabled: false,
        lastSync: null,
        pending: 0,
        code: null,
      };
    }
    const db = await getDatabase();
    const s = await readSettings(db);
    const token = s.enabled ? await SecureStore.getItemAsync(TOKEN_KEY) : null;
    return { enabled: s.enabled, lastSync: s.lastSync, pending: s.enabled ? await pendingCount(db) : 0, code: token && s.shopId ? `${s.shopId}.${token}` : null };
  },

  /** First phone: creates the shop in the cloud, then sends everything that is already here. */
  async enable(): Promise<CloudStatus> {
    requireCloudAccess();
    const db = await getDatabase();
    const shop = await getActiveShop();
    if (!shop) throw new Error('Pehle dukaan banayein.');
    const reg = z.object({ token: z.string() }).parse(await call('/sync/register', 'POST', undefined, { shop_id: shop.id, name: shop.name }));
    await SecureStore.setItemAsync(TOKEN_KEY, reg.token);
    await startSyncing(db, { shopId: shop.id, existingData: true });
    await syncNow(db, syncApi, reg.token);
    return cloud.status();
  },

  /** Second phone: joins the shop with the code from the first phone. */
  async join(code: string): Promise<CloudStatus> {
    requireCloudAccess();
    const [shopId, token] = code.trim().split('.');
    if (!shopId || !token) throw new Error('Code galat hai. Pehle phone ka code poora copy karein.');
    const info = z.object({ shop_id: z.string(), name: z.string() }).parse(await call('/sync/shop', 'GET', token));
    if (info.shop_id !== shopId) throw new Error('Code galat hai.');
    await adoptSyncedShop({ id: info.shop_id, name: info.name });
    const db = await getDatabase();
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await startSyncing(db, { shopId: info.shop_id, existingData: false, deviceCode: newDeviceCode() });
    await syncNow(db, syncApi, token);
    return cloud.status();
  },

  async syncNow(): Promise<CloudStatus> {
    requireCloudAccess();
    // Task 20 kill switch: the server can pause sync for everyone (docs/RELEASE.md)
    if (!isEnabled('sync')) throw new Error('Cloud backup abhi kuch der ke liye band hai. Aapka data phone par mehfooz hai.');
    const db = await getDatabase();
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) throw new Error('Cloud backup band hai.');
    await syncNow(db, syncApi, token);
    return cloud.status();
  },

  /** Turns sync off on this phone. `deleteCloudCopy`: also erases the shop from the server for every phone. */
  async disable(deleteCloudCopy: boolean): Promise<CloudStatus> {
    requireCloudAccess();
    const db = await getDatabase();
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (deleteCloudCopy && token) await call('/sync/shop', 'DELETE', token);
    await stopSyncing(db);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return cloud.status();
  },
};
