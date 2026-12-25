import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Network from 'expo-network';

import { useOnline } from '@/shared/hooks/useOnline';

const mockTest = jest.fn();
jest.mock('@/data/ServicesProvider', () => ({
  useServices: () => ({ server: { test: mockTest } }),
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(),
}));

const net = Network as unknown as {
  getNetworkStateAsync: jest.Mock;
  addNetworkStateListener: jest.Mock;
};

let listener: (s: { isConnected: boolean }) => void;

afterEach(() => jest.clearAllTimers());

beforeEach(() => {
  mockTest.mockReset();
  net.getNetworkStateAsync.mockReset();
  net.addNetworkStateListener.mockImplementation((cb) => {
    listener = cb;
    return { remove: jest.fn() };
  });
});

describe('useOnline', () => {
  test('offline when the phone has no network', async () => {
    net.getNetworkStateAsync.mockResolvedValue({ isConnected: false });
    const { result } = await renderHook(() => useOnline());
    await waitFor(() => expect(result.current).toBe(false));
    expect(mockTest).not.toHaveBeenCalled();
  });

  test('online when the network is up and the server answers', async () => {
    net.getNetworkStateAsync.mockResolvedValue({ isConnected: true });
    mockTest.mockResolvedValue({ ok: true });
    const { result } = await renderHook(() => useOnline());
    await waitFor(() => expect(result.current).toBe(true));
  });

  test('offline when the server check fails', async () => {
    net.getNetworkStateAsync.mockResolvedValue({ isConnected: true });
    mockTest.mockRejectedValue(new Error('down'));
    const { result } = await renderHook(() => useOnline());
    await waitFor(() => expect(result.current).toBe(false));
  });

  test('reacts to the network going away and coming back', async () => {
    net.getNetworkStateAsync.mockResolvedValue({ isConnected: true });
    mockTest.mockResolvedValue({ ok: true });
    const { result } = await renderHook(() => useOnline());
    await waitFor(() => expect(result.current).toBe(true));
    await act(() => listener({ isConnected: false }));
    mockTest.mockResolvedValue({ ok: true });
    await act(() => listener({ isConnected: true }));
    await waitFor(() => expect(result.current).toBe(true));
  });
});
