/**
 * Phase 2: "Dukaan shuru". While the shop is open, a foreground service of type `microphone` keeps
 * the app alive so listening continues with the screen off. Android only starts it while the app
 * is on screen, so it is started when voice turns on and stopped when voice turns off.
 * Notifee is loaded lazily: Expo Go and iOS simply return false.
 */
import { Platform } from 'react-native';

const CHANNEL_ID = 'rozzy-shift';

let running = false;
let registered = false;
let release: (() => void) | null = null;

// required when used, so a phone or runtime without the native module only fails inside startShift's try
function loadNotifee(): typeof import('@notifee/react-native') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@notifee/react-native');
}

export const isShiftRunning = (): boolean => running;

export async function startShift(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (running) return true;

  try {
    const lib = loadNotifee();
    const notifee = lib.default;

    await notifee.requestPermission(); // Android 13+: the notification may be refused, the service still runs
    const channelId = await notifee.createChannel({
      id: CHANNEL_ID,
      name: 'Dukaan shuru',
      importance: lib.AndroidImportance.LOW,
    });

    if (!registered) {
      notifee.registerForegroundService(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );
      registered = true;
    }

    await notifee.displayNotification({
      id: CHANNEL_ID,
      title: 'Rozzy sun rahi hai',
      body: 'Dukaan shuru hai. Bill ke liye "Hello Rozzy" kahein.',
      android: {
        channelId,
        asForegroundService: true,
        ongoing: true,
        foregroundServiceTypes: [lib.AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MICROPHONE],
        pressAction: { id: 'default' },
      },
    });

    running = true;
    return true;
  } catch {
    running = false;
    return false;
  }
}

export async function stopShift(): Promise<void> {
  const wasRunning = running;
  running = false;
  release?.();
  release = null;
  if (!wasRunning) return;
  try {
    await loadNotifee().default.stopForegroundService();
  } catch {
    // nothing to stop
  }
}
