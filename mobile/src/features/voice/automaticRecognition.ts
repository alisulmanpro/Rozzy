import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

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
    const state =
      await ExpoSpeechRecognitionModule.getStateAsync();

    if (!isActive() || state !== 'inactive') {
      return false;
    }

    ExpoSpeechRecognitionModule.start({
      lang: 'ur-PK',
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
