import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

import { CHUNK, sessionStorage } from '@/data/api/sessionStorage';
import { detectLocation } from '@/data/device/location';
import { pickPhoto, removeSavedPhotos } from '@/data/device/photo';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));
const mockDeleted: string[] = [];
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    name: string;
    constructor(...parts: unknown[]) {
      this.name = String(parts[parts.length - 1]);
      this.uri = parts.length > 1 ? `file:///docs/${this.name}` : this.name;
    }
    async copy() {}
    delete() {
      mockDeleted.push(this.name);
    }
  }
  return { File, Paths: { document: { list: () => [new File('x', 'profile-1.jpg'), new File('x', 'rozzy.db')] } } };
});
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const location = Location as jest.Mocked<typeof Location>;

it('saves a long session in pieces and removes all of them', async () => {
  const value = 'x'.repeat(CHUNK * 2 + 5);
  await sessionStorage.setItem('sb:token', value);
  expect(await sessionStorage.getItem('sb:token')).toBe(value);
  await sessionStorage.removeItem('sb:token');
  expect(await sessionStorage.getItem('sb:token')).toBeNull();
  expect(await SecureStore.getItemAsync('sb_token.0')).toBeNull();
});

it('takes the location with its address', async () => {
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
  location.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 32.1, longitude: 74.8, accuracy: 12 } } as never);
  location.reverseGeocodeAsync.mockResolvedValue([{ street: 'Main Bazar', city: 'Narowal' }] as never);
  expect(await detectLocation()).toEqual({ latitude: 32.1, longitude: 74.8, accuracyM: 12, address: 'Main Bazar, Narowal', city: 'Narowal' });
  location.reverseGeocodeAsync.mockRejectedValue(new Error('no network'));
  expect((await detectLocation()).address).toBeNull();
});

it('refuses without permission or a position', async () => {
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as never);
  await expect(detectLocation()).rejects.toThrow('ijazat');
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
  location.getCurrentPositionAsync.mockRejectedValue(new Error('gps off'));
  await expect(detectLocation()).rejects.toThrow('GPS');
});

it('returns the chosen photo, or nothing when cancelled', async () => {
  const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;
  launch.mockResolvedValueOnce({ canceled: true, assets: null }).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///a.jpg' }] });
  expect(await pickPhoto()).toBeNull();
  expect(await pickPhoto()).toEqual({ uri: expect.stringMatching(/^file:\/\/\/docs\/profile-\d+\.jpg$/), mimeType: 'image/jpeg' });
  removeSavedPhotos();
  expect(mockDeleted).toEqual(['profile-1.jpg']);
});
