import { deleteAccount, getCloudShop, getProfile, saveCloudShop, signInWithIdToken, updateFullName, updatePhoto } from '@/data/api/account';

const mockUserId = 'u1';
const mockLog: unknown[][] = [];
let mockRow: Record<string, unknown> | null = null;
let mockFiles: { name: string }[] = [];
let mockError: { message: string } | null = null;

jest.mock('@/data/api/supabase', () => {
  const table = (name: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mockRow, error: mockError }) }) }),
    upsert: async (row: unknown) => {
      mockLog.push(['upsert', name, row]);
      return { error: mockError };
    },
  });
  const bucket = {
    createSignedUrl: async (path: string) => ({ data: { signedUrl: `signed:${path}` } }),
    upload: async (path: string) => {
      mockLog.push(['upload', path]);
      return { error: mockError };
    },
    list: async () => ({ data: mockFiles, error: null }),
    remove: async (paths: string[]) => {
      mockLog.push(['remove', paths]);
      return { error: null };
    },
  };
  return {
    getSupabase: () => ({
      from: table,
      storage: { from: () => bucket },
      rpc: async (fn: string) => {
        mockLog.push(['rpc', fn]);
        return { error: mockError };
      },
      auth: {
        getSession: async () => ({ data: { session: { user: { id: mockUserId } } } }),
        signInWithIdToken: async () => ({
          data: { user: { id: mockUserId, email: 'a@b.c', user_metadata: { sub: 'google-1', full_name: 'Ali' } } },
          error: mockError,
        }),
        signOut: async () => void mockLog.push(['signOut']),
      },
    }),
  };
});

beforeEach(() => {
  mockLog.length = 0;
  mockRow = null;
  mockFiles = [];
  mockError = null;
});

it('signs in with the Google token and keeps the Google id as account id', async () => {
  expect(await signInWithIdToken('token', 'nonce')).toEqual({ account_id: 'google-1', email: 'a@b.c', name: 'Ali' });
});

it('reads the profile and prefers the uploaded photo over the Google one', async () => {
  mockRow = { email: 'a@b.c', full_name: 'Ali', avatar_url: 'google-photo', avatar_path: null };
  expect((await getProfile()).photoUrl).toBe('google-photo');
  mockRow = { ...mockRow, avatar_path: 'u1/avatar.jpg' };
  expect((await getProfile()).photoUrl).toBe('signed:u1/avatar.jpg');
});

it('saves name, photo (in the own folder) and shop with its location', async () => {
  globalThis.fetch = jest.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(1) })) as never;
  await updateFullName('  Ali Sulman ');
  await updatePhoto({ uri: 'file:///a.png', mimeType: 'image/png' });
  await saveCloudShop({ name: 'Ali Store', location: { latitude: 32.1, longitude: 74.8, accuracyM: 10, address: 'Narowal', city: 'Narowal' } });
  expect(mockLog[0][2]).toMatchObject({ id: 'u1', full_name: 'Ali Sulman' });
  expect(mockLog[1]).toEqual(['upload', 'u1/avatar.png']);
  expect(mockLog[3][2]).toMatchObject({ owner_id: 'u1', name: 'Ali Store', latitude: 32.1, address: 'Narowal' });
  await expect(updateFullName(' ')).rejects.toThrow('required');
});

it('reports server errors', async () => {
  mockError = { message: 'offline' };
  await expect(getCloudShop()).rejects.toThrow('offline');
});

it('deletes photos, then the account, then signs out', async () => {
  mockFiles = [{ name: 'avatar.jpg' }];
  await deleteAccount();
  expect(mockLog).toEqual([['remove', ['u1/avatar.jpg']], ['rpc', 'delete_own_account'], ['signOut']]);
});
