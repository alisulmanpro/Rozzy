/**
 * Rozzy's voice (text-to-speech). Task 7: pulled out of the Voice screen.
 * The text is ALWAYS shown too, so a phone with no working speech engine still
 * shows it and the flow carries on (B12).
 */
import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import * as Speech from 'expo-speech';

import type { VoiceEvent } from '@/domain/voice/voiceMachine';

import { loadSelectedVoiceId } from '../voicePreference';
import { pickVoice } from '../voiceTts';

/** If the phone's text-to-speech says nothing for this long, show the text and carry on. */
export const TTS_START_TIMEOUT_MS = 6000;

export type Speak = (text: string, onFinish?: () => void, show?: boolean) => Promise<void>;

export function useAssistantVoice(dispatch: Dispatch<VoiceEvent>, mounted: { current: boolean }) {
  const voiceRef = useRef<Speech.Voice | null>(null);
  const lookedUpRef = useRef(false);
  const watchRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWatch = () => {
    if (watchRef.current) clearTimeout(watchRef.current);
    watchRef.current = null;
  };

  /** Finds the voice once: the one picked in Settings, else the best Urdu/Hindi voice. */
  const findVoice = async () => {
    if (lookedUpRef.current) return voiceRef.current;
    const [savedId, voices] = await Promise.all([loadSelectedVoiceId(), Speech.getAvailableVoicesAsync()]);
    lookedUpRef.current = true;
    voiceRef.current = pickVoice(voices, savedId);
    return voiceRef.current;
  };

  const speak: Speak = useCallback(
    async (text, onFinish, show = true) => {
      if (!mounted.current) return;
      if (show) dispatch({ type: 'MESSAGE', text });

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearWatch();
        if (mounted.current) onFinish?.();
      };
      const couldNotSpeak = () => {
        if (mounted.current) dispatch({ type: 'TTS_FAILED', text });
        finish();
      };

      try {
        const voice = await findVoice().catch(() => null);
        if (!mounted.current) return;

        // some phones never answer when they have no speech engine: do not wait for ever
        clearWatch();
        watchRef.current = setTimeout(couldNotSpeak, TTS_START_TIMEOUT_MS);

        Speech.speak(text, {
          ...(voice ? { voice: voice.identifier } : {}),
          language: voice?.language ?? 'ur-PK',
          pitch: 1,
          rate: 0.9,
          onStart: () => {
            clearWatch();
            if (mounted.current) dispatch({ type: 'TTS_START' });
          },
          onDone: () => {
            if (mounted.current) dispatch({ type: 'TTS_END' });
            finish();
          },
          onStopped: () => {
            clearWatch();
            if (mounted.current) dispatch({ type: 'TTS_END' });
          },
          onError: couldNotSpeak,
        });
      } catch {
        couldNotSpeak();
      }
    },
    // dispatch and the mounted ref never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const stopSpeaking = useCallback(() => {
    clearWatch();
    Speech.stop();
  }, []);

  useEffect(() => stopSpeaking, [stopSpeaking]);

  return { speak, stopSpeaking };
}
