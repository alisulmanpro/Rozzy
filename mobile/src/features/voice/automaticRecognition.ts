import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const URDU = /^ur(?:[-_]|$)/i;
const RECHECK_MS = 60_000;
let onDeviceCache: { value: boolean; at: number } | null = null;

async function installedUrdu(androidRecognitionServicePackage?: string): Promise<boolean> {
  const { installedLocales } = await ExpoSpeechRecognitionModule.getSupportedLocales(
    androidRecognitionServicePackage ? { androidRecognitionServicePackage } : {},
  );
  return installedLocales.some((locale) => URDU.test(locale));
}

/**
 * Phase 1: use the phone's offline recognizer when Google's Urdu pack is installed, so a bill never
 * waits for the internet. Without the pack we keep the online recognizer instead of failing.
 * A "no" is checked again after a minute (the shopkeeper may download the pack meanwhile).
 */
export async function canRecognizeOnDevice(now: number = Date.now()): Promise<boolean> {
  if (onDeviceCache && (onDeviceCache.value || now - onDeviceCache.at < RECHECK_MS)) {
    return onDeviceCache.value;
  }

  let value = false;
  try {
    if (ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) {
      value = await installedUrdu().catch(() => false);
      if (!value) value = await installedUrdu('com.google.android.as').catch(() => false);
    }
  } catch {
    value = false;
  }

  onDeviceCache = { value, at: now };
  return value;
}

/** The last answer of canRecognizeOnDevice (false until it ran). For code that cannot await. */
export function onDeviceKnown(): boolean {
  return onDeviceCache?.value ?? false;
}

/** For tests. */
export function resetOnDeviceCache(): void {
  onDeviceCache = null;
}

export async function prepareAutomaticRecognition(): Promise<boolean> {
  const permission =
    await ExpoSpeechRecognitionModule.getPermissionsAsync();

  if (!permission.granted) {
    console.log('[ROZZY Voice] Microphone permission required');
    return false;
  }

  return ExpoSpeechRecognitionModule.isRecognitionAvailable();
}

export async function stopAutomaticRecognition(): Promise<boolean> {
  try {
    const state =
      await ExpoSpeechRecognitionModule.getStateAsync();

    if (state === 'inactive') return true;

    ExpoSpeechRecognitionModule.abort();

    for (let attempt = 0; attempt < 30; attempt++) {
      await delay(100);

      const current =
        await ExpoSpeechRecognitionModule.getStateAsync();

      if (current === 'inactive') return true;
    }

    return false;
  } catch {
    return false;
  }
}

export async function startAutomaticRecognition(
  standby: boolean,
  isActive: () => boolean,
): Promise<boolean> {
  if (!isActive()) return false;

  try {
    const requiresOnDeviceRecognition = await canRecognizeOnDevice();

    if (!isActive()) return false;

    const state =
      await ExpoSpeechRecognitionModule.getStateAsync();

    if (!isActive() || state !== 'inactive') {
      return false;
    }

    ExpoSpeechRecognitionModule.start({
      lang: 'ur-PK',
      requiresOnDeviceRecognition,
      interimResults: false,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: standby
        ? ['Hello Rozzy', 'Hello Rozy', 'ہیلو روزی']
        : [
            'Ji haan', 'Bill bana do',
            'جی ہاں', 'بل بنا دو', 'بس',
            'گھی', 'چینی', 'نمک', 'آٹا',
            'چاول', 'دال', 'دودھ', 'تیل',
            'کلو', 'گرام', 'لیٹر', 'پاؤ',
            'درجن', 'پیکٹ', 'عدد',
            'روپے', 'فی کلو', 'فی لیٹر',
            'کے حساب سے',
            'دو کلو گھی',
            'تین کلو نمک',
            'ghee', 'namak', 'cheeni',
            'kilo', 'rate', 'rupees',
          ],
      volumeChangeEventOptions: {
        enabled: true,
        intervalMillis: 100,
      },
    });

    return true;
  } catch {
    return false;
  }
}
