import * as Speech from 'expo-speech';
import { normalizeUrduSpeech } from './urduPronunciation';

const ROZZY_VOICE_ID = 'ur-pk-x-cfn-local';

let speechGeneration = 0;
let cancelPendingSpeech: (() => void) | null = null;

export async function stopAutomaticSpeech(): Promise<void> {
  speechGeneration++;
  cancelPendingSpeech?.();
  cancelPendingSpeech = null;
  await Speech.stop();
}

export async function getSelectedUrduVoice(): Promise<Speech.Voice | null> {
  const voices = await Speech.getAvailableVoicesAsync();

  return voices.find(
    (voice) =>
      voice.identifier === ROZZY_VOICE_ID &&
      /^ur(?:[-_]|$)/i.test(voice.language),
  ) ?? null;
}

export async function speakAutomaticPrompt(
  text: string,
  isActive: () => boolean,
): Promise<boolean> {
  if (!isActive()) return false;

  const generation = ++speechGeneration;
  cancelPendingSpeech?.();

  const active = () =>
    isActive() && generation === speechGeneration;

  try {
    const voice = await getSelectedUrduVoice();

    if (!voice || !active()) return false;

    await Speech.stop();

    if (!active()) return false;

    return await new Promise<boolean>((resolve) => {
      let finished = false;

      const finish = (success: boolean) => {
        if (finished) return;

        finished = true;
        clearTimeout(timeout);

        if (cancelPendingSpeech === cancel) {
          cancelPendingSpeech = null;
        }

        resolve(success && active());
      };

      const cancel = () => finish(false);

      const timeout = setTimeout(() => {
        const shouldStop = active();
        finish(false);

        if (shouldStop) {
          void Speech.stop().catch(() => {});
        }
      }, 30000);

      cancelPendingSpeech = cancel;

      try {
        Speech.speak(normalizeUrduSpeech(text), {
          voice: voice.identifier,
          language: voice.language,
          pitch: 1,
          rate: 0.9,
          onDone: () => finish(true),
          onStopped: () => finish(false),
          onError: () => finish(false),
        });
      } catch {
        finish(false);
      }
    });
  } catch {
    return false;
  }
}
