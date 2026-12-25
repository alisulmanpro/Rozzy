import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import {
  canRecognizeOnDevice,
  startAutomaticRecognition,
  onDeviceKnown,
  resetOnDeviceCache,
} from '@/features/voice/automaticRecognition';

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    supportsOnDeviceRecognition: jest.fn(),
    getSupportedLocales: jest.fn(),
    getStateAsync: jest.fn(),
    start: jest.fn(),
  },
}));

const mockModule = ExpoSpeechRecognitionModule as unknown as {
  supportsOnDeviceRecognition: jest.Mock;
  getSupportedLocales: jest.Mock;
  getStateAsync: jest.Mock;
  start: jest.Mock;
};

beforeEach(() => {
  resetOnDeviceCache();
  mockModule.supportsOnDeviceRecognition.mockReset();
  mockModule.getSupportedLocales.mockReset();
});

describe('offline recognizer switch', () => {
  test('on when the Urdu pack is installed', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(true);
    mockModule.getSupportedLocales.mockResolvedValue({ locales: ['ur-PK'], installedLocales: ['en-US', 'ur-PK'] });
    expect(await canRecognizeOnDevice(0)).toBe(true);
    expect(onDeviceKnown()).toBe(true);
  });

  test('off when the phone has no Urdu pack, so the online recognizer still works', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(true);
    mockModule.getSupportedLocales.mockResolvedValue({ locales: ['ur-PK'], installedLocales: ['en-US'] });
    expect(await canRecognizeOnDevice(0)).toBe(false);
    expect(onDeviceKnown()).toBe(false);
  });

  test('off when the phone cannot recognise on device at all', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(false);
    expect(await canRecognizeOnDevice(0)).toBe(false);
    expect(mockModule.getSupportedLocales).not.toHaveBeenCalled();
  });

  test('a "no" is checked again after a minute (the pack may have been downloaded)', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(true);
    mockModule.getSupportedLocales.mockResolvedValue({ locales: [], installedLocales: [] });
    expect(await canRecognizeOnDevice(0)).toBe(false);
    mockModule.getSupportedLocales.mockResolvedValue({ locales: ['ur-PK'], installedLocales: ['ur-PK'] });
    expect(await canRecognizeOnDevice(10_000)).toBe(false);
    expect(await canRecognizeOnDevice(61_000)).toBe(true);
  });
});

describe('starting the recognizer', () => {
  test('asks the phone for offline mode when the Urdu pack is there', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(true);
    mockModule.getSupportedLocales.mockResolvedValue({ locales: ['ur-PK'], installedLocales: ['ur-PK'] });
    mockModule.getStateAsync.mockResolvedValue('inactive');
    expect(await startAutomaticRecognition(false, () => true)).toBe(true);
    expect(mockModule.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'ur-PK', requiresOnDeviceRecognition: true }),
    );
  });

  test('keeps the online recognizer when there is no pack', async () => {
    mockModule.supportsOnDeviceRecognition.mockReturnValue(false);
    mockModule.getStateAsync.mockResolvedValue('inactive');
    mockModule.start.mockClear();
    expect(await startAutomaticRecognition(true, () => true)).toBe(true);
    expect(mockModule.start).toHaveBeenCalledWith(
      expect.objectContaining({ requiresOnDeviceRecognition: false }),
    );
  });

  test('does not start when the screen is no longer active', async () => {
    mockModule.start.mockClear();
    expect(await startAutomaticRecognition(false, () => false)).toBe(false);
    expect(mockModule.start).not.toHaveBeenCalled();
  });
});
