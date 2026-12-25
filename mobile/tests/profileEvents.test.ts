import * as accountApi from '@/data/api/account';
import { getDatabase } from '@/data/db/database';
import { INITIAL_SCHEMA_SQL } from '@/data/db/schema';
import { flushProfileEvents, pauseProfileEvents, subscribeProfileEvents } from '@/data/events/profileEvents';
import { cacheProfile, getLocalProfile, listEvents, saveProfileChanges } from '@/data/repositories/profileRepository';
import { createShop, getActiveShop } from '@/data/repositories/shopRepository';

import { createExpoDbAdapter, openMemoryDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));
jest.mock('@/data/api/googleSession', () => ({ getGoogleSession: jest.fn(async () => 'g1') }));
jest.mock('@/data/api/account', () => ({
  updateFullName: jest.fn(),
  updatePhoto: jest.fn(),
  getCloudShop: jest.fn(async () => null),
  saveCloudShop: jest.fn(),
}));

const api = accountApi as jest.Mocked<typeof accountApi>;
let raw: ReturnType<typeof openMemoryDb>;

beforeEach(() => {
  jest.clearAllMocks();
  raw = openMemoryDb();
  raw.exec(INITIAL_SCHEMA_SQL);
  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(raw));
});
afterEach(() => raw.close());

it('saves on the phone and keeps the event while offline, then sends and deletes it', async () => {
  const shop = await createShop({ name: 'Old' }, 'g1');
  api.updateFullName.mockRejectedValueOnce(new Error('offline'));
  api.saveCloudShop.mockRejectedValueOnce(new Error('offline'));
  await saveProfileChanges('g1', [
    { type: 'profile.name', payload: { fullName: 'Ali' } },
    { type: 'shop.name', payload: { shopId: shop.id, name: 'New' } },
  ]);
  expect((await getActiveShop())?.name).toBe('New');

  await flushProfileEvents();
  expect(await getLocalProfile('g1')).toMatchObject({ fullName: 'Ali', pending: 2 });

  const changed = jest.fn();
  const stop = subscribeProfileEvents(changed);
  await flushProfileEvents();
  stop();
  expect(api.saveCloudShop).toHaveBeenLastCalledWith({ id: shop.id, name: 'New' });
  expect((await getLocalProfile('g1')).pending).toBe(0);
  expect(changed).toHaveBeenCalled();
});

it('sends only the last change of a kind, and the cloud copy does not undo a waiting one', async () => {
  await saveProfileChanges('g1', [{ type: 'profile.name', payload: { fullName: 'One' } }]);
  await saveProfileChanges('g1', [{ type: 'profile.name', payload: { fullName: 'Two' } }]);
  await cacheProfile('g1', { email: 'a@b.c', fullName: 'Cloud', photoUrl: 'remote' });
  expect(await getLocalProfile('g1')).toEqual({ email: 'a@b.c', fullName: 'Two', photoUrl: 'remote', pending: 1 });
  await flushProfileEvents();
  expect(api.updateFullName.mock.calls).toEqual([['Two']]);
  await cacheProfile('g1', { email: null, fullName: 'Cloud', photoUrl: null });
  expect(await getLocalProfile('g1')).toMatchObject({ email: 'a@b.c', fullName: 'Cloud' });
});

it('keeps a change made while the older one is being sent', async () => {
  await saveProfileChanges('g1', [{ type: 'profile.name', payload: { fullName: 'One' } }]);
  api.updateFullName.mockImplementationOnce(async () => {
    await saveProfileChanges('g1', [{ type: 'profile.name', payload: { fullName: 'Two' } }]);
    void flushProfileEvents();
  });
  await flushProfileEvents();
  expect(api.updateFullName.mock.calls).toEqual([['One'], ['Two']]);
  expect(await listEvents('g1')).toHaveLength(0);
});

it('sends nothing while paused', async () => {
  await saveProfileChanges('g1', [{ type: 'profile.photo', payload: { uri: 'file:///p.jpg', mimeType: 'image/jpeg' } }]);
  const resume = await pauseProfileEvents();
  await flushProfileEvents();
  expect(api.updatePhoto).not.toHaveBeenCalled();
  resume();
  await flushProfileEvents();
  expect(api.updatePhoto).toHaveBeenCalledWith({ uri: 'file:///p.jpg', mimeType: 'image/jpeg' });
});
