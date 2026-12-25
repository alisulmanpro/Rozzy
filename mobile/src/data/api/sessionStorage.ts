/**
 * Where Supabase keeps the login tokens: the phone's secure store, not plain storage.
 * A session is longer than one secure-store value may be, so it is saved in pieces.
 */
import * as SecureStore from 'expo-secure-store';

export const CHUNK = 1800;
const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

async function removeItem(rawKey: string): Promise<void> {
  const key = safe(rawKey);
  const n = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
  for (let i = 0; i < n; i += 1) await SecureStore.deleteItemAsync(partKey(key, i));
  await SecureStore.deleteItemAsync(countKey(key));
}

export const sessionStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = safe(rawKey);
    const n = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
    if (!n) return null;
    const parts: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const part = await SecureStore.getItemAsync(partKey(key, i));
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },
  async setItem(rawKey: string, value: string): Promise<void> {
    await removeItem(rawKey);
    const key = safe(rawKey);
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i += 1) {
      await SecureStore.setItemAsync(partKey(key, i), value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(countKey(key), String(n));
  },
  removeItem,
};
