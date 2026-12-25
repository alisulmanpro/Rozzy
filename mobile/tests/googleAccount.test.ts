import { INITIAL_SCHEMA_SQL, V6_SQL } from '@/data/db/schema';
import { getDatabase } from '@/data/db/database';
import { createShop, getActiveShop, startGoogleSession } from '@/data/repositories/shopRepository';
import { getShopForGoogleAccount } from '@/data/repositories/googleAccountRepository';
import { clearGoogleSession, getGoogleSession, saveGoogleSession } from '@/data/api/googleSession';
import { verifyGoogleAccount } from '@/data/api/googleAuth';
import { createExpoDbAdapter, openMemoryDb } from './helpers/sqlite';

const mockStore = new Map<string, string>();
const mockRequest = jest.fn();

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));
jest.mock('@/data/api/http', () => ({ request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock('expo-secure-store', () => ({
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

let raw: ReturnType<typeof openMemoryDb>;
beforeEach(() => {
  raw = openMemoryDb();
  raw.exec(INITIAL_SCHEMA_SQL);
  raw.exec(V6_SQL);
  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(raw));
  mockStore.clear();
  mockRequest.mockReset();
});
afterEach(() => raw.close());

describe('Google account shops', () => {
  it('links a new shop to the Google account and opens it again on sign-in', async () => {
    const shop = await createShop({ name: 'Ali Store' }, 'google-123');
    expect((await getShopForGoogleAccount('google-123'))?.id).toBe(shop.id);

    const reopened = await startGoogleSession('google-123');
    expect(reopened?.id).toBe(shop.id);
    expect((await getActiveShop())?.id).toBe(shop.id);
  });

  it('returns no shop for an unknown account and ends the session', async () => {
    await createShop({ name: 'Ali Store' }, 'google-123');
    expect(await startGoogleSession('someone-else')).toBeNull();
    expect(await getActiveShop()).toBeNull();
    expect(await getShopForGoogleAccount('someone-else')).toBeNull();
  });

  it('rejects a blank account id', async () => {
    await expect(createShop({ name: 'Ali Store' }, '  ')).rejects.toThrow('Invalid Google account');
    await expect(startGoogleSession(' ')).rejects.toThrow('Invalid Google account');
  });
});

describe('Google session storage', () => {
  it('saves, reads and clears the signed-in account', async () => {
    await saveGoogleSession(' google-123 ');
    expect(await getGoogleSession()).toBe('google-123');
    await clearGoogleSession();
    expect(await getGoogleSession()).toBeNull();
  });

  it('refuses to save a blank account', async () => {
    await expect(saveGoogleSession('  ')).rejects.toThrow('Invalid Google account');
  });
});

describe('verifyGoogleAccount', () => {
  const original = process.env.EXPO_PUBLIC_AUTH_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_AUTH_URL;
    else process.env.EXPO_PUBLIC_AUTH_URL = original;
  });

  it('posts the token to the secure auth server and returns the verified account', async () => {
    process.env.EXPO_PUBLIC_AUTH_URL = 'https://api.example.test/';
    mockRequest.mockResolvedValue({ verified: true, account_id: 'g1', email: null, name: 'Ali' });
    await expect(verifyGoogleAccount('token')).resolves.toEqual({ verified: true, account_id: 'g1', email: null, name: 'Ali' });
    expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://api.example.test/v1/auth/google', method: 'POST', body: { id_token: 'token' },
    }));
  });

  it('refuses a server that is not HTTPS', async () => {
    process.env.EXPO_PUBLIC_AUTH_URL = 'http://api.example.test';
    await expect(verifyGoogleAccount('token')).rejects.toThrow('secure HTTPS');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('rejects an answer that is not verified', async () => {
    process.env.EXPO_PUBLIC_AUTH_URL = 'https://api.example.test';
    mockRequest.mockResolvedValue({ verified: false, account_id: 'g1', email: null, name: null });
    await expect(verifyGoogleAccount('token')).rejects.toThrow();
  });
});
