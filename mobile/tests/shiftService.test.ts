const mockNotifee = {
  requestPermission: jest.fn().mockResolvedValue({}),
  createChannel: jest.fn().mockResolvedValue('rozzy-shift'),
  registerForegroundService: jest.fn(),
  displayNotification: jest.fn().mockResolvedValue('id'),
  stopForegroundService: jest.fn().mockResolvedValue(undefined),
};
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: mockNotifee,
  AndroidImportance: { LOW: 2 },
  AndroidForegroundServiceType: { FOREGROUND_SERVICE_TYPE_MICROPHONE: 128 },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

import { isShiftRunning, startShift, stopShift } from '@/features/voice/shiftService';

describe('Dukaan shuru service', () => {
  test('starts a microphone foreground service once and stops it', async () => {
    expect(await startShift()).toBe(true);
    expect(isShiftRunning()).toBe(true);
    expect(mockNotifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        android: expect.objectContaining({ asForegroundService: true, foregroundServiceTypes: [128] }),
      }),
    );

    expect(await startShift()).toBe(true); // already running: nothing new
    expect(mockNotifee.displayNotification).toHaveBeenCalledTimes(1);

    // the service task Notifee keeps alive ends when the shift stops
    const task = mockNotifee.registerForegroundService.mock.calls[0][0] as () => Promise<void>;
    const ended = task();
    await stopShift();
    await expect(ended).resolves.toBeUndefined();
    expect(isShiftRunning()).toBe(false);
    expect(mockNotifee.stopForegroundService).toHaveBeenCalledTimes(1);

    await stopShift(); // not running: nothing to stop
    expect(mockNotifee.stopForegroundService).toHaveBeenCalledTimes(1);
  });

  test('returns false when Notifee fails (for example Expo Go)', async () => {
    mockNotifee.displayNotification.mockRejectedValueOnce(new Error('no native module'));
    expect(await startShift()).toBe(false);
    expect(isShiftRunning()).toBe(false);
  });
});
