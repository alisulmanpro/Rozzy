/** Task 20: remote flags (kill switches): safe defaults, only known boolean flags, kept for offline. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { FLAG_DEFAULTS, isEnabled, loadFlags, mergeFlags, refreshFlags, resetFlags } from '@/data/featureFlags';

const mockRequest = jest.fn();
jest.mock('@/data/api/http', () => ({ request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock('@/data/api/client', () => ({ getApiUrl: async () => 'https://api.test' }));

beforeEach(async () => {
  mockRequest.mockReset();
  resetFlags();
  await AsyncStorage.clear();
});

describe('feature flags', () => {
  it('starts with the safe defaults', () => {
    expect(isEnabled('sync')).toBe(true);
    expect(isEnabled('voice_v2')).toBe(false);
  });

  it('ignores unknown names and non-boolean values', () => {
    expect(mergeFlags({ sync: 'no', voice_v2: true, hacked: true })).toEqual({ sync: true, voice_v2: true });
    expect(mergeFlags({})).toEqual(FLAG_DEFAULTS);
  });

  it('a server answer switches a flag off, and the phone remembers it', async () => {
    mockRequest.mockResolvedValue({ flags: { sync: false, voice_v2: false } });
    await refreshFlags();
    expect(isEnabled('sync')).toBe(false);

    resetFlags(); // app restarted, offline
    expect(isEnabled('sync')).toBe(true);
    await loadFlags();
    expect(isEnabled('sync')).toBe(false);
  });

  it('keeps the old flags when the server is away or answers rubbish', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    await expect(refreshFlags()).resolves.toBeUndefined();
    mockRequest.mockResolvedValue({ nonsense: 1 });
    await refreshFlags();
    expect(isEnabled('sync')).toBe(true);
  });
});
