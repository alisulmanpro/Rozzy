/**
 * The phone's speech recognition, wired to the bill session and the state machine (Task 7).
 * One bill session = everything said until "bas", 3 seconds of silence or the stop tap (billSession.ts).
 */
import { useEffect, useRef, useState, type Dispatch } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

import { BillSession } from '@/domain/voice/billSession';
import { describeRecognitionError } from '@/domain/voice/voiceErrors';
import type { VoiceEvent } from '@/domain/voice/voiceMachine';
import { pickRecognitionLanguage } from '@/domain/voice/voiceSession';

import { canRecognizeOnDevice, onDeviceKnown } from '../automaticRecognition';

export function useRecognition(dispatch: Dispatch<VoiceEvent>, onSentence: (sentence: string) => void) {
  const [session] = useState(
    () =>
      new BillSession(
        {
          start: (lang) =>
            ExpoSpeechRecognitionModule.start({
              lang,
              requiresOnDeviceRecognition: lang.startsWith('ur') && onDeviceKnown(),
              interimResults: true,
              continuous: true,
              maxAlternatives: 1,
              volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
            }),
          stop: () => ExpoSpeechRecognitionModule.stop(),
          abort: () => ExpoSpeechRecognitionModule.abort(),
        },
        { onTranscript: () => {}, onMessage: () => {}, onSentence: () => {} },
      ),
  );

  // the session always calls the newest handler
  const sentenceRef = useRef(onSentence);
  useEffect(() => {
    sentenceRef.current = onSentence;
  });

  useEffect(() => {
    session.setCallbacks({
      onTranscript: (text, raw) => dispatch({ type: 'TRANSCRIPT', text, raw }),
      onMessage: (text) => dispatch({ type: 'MESSAGE', text }),
      onSentence: (sentence) => sentenceRef.current(sentence),
    });
  }, [session, dispatch]);

  const micState = () => dispatch({ type: session.isOpen ? 'MIC_OPENED' : 'MIC_CLOSED' });

  useSpeechRecognitionEvent('start', () => {
    session.onStart();
    micState();
  });
  useSpeechRecognitionEvent('end', () => {
    session.onEnd();
    micState();
  });
  useSpeechRecognitionEvent('speechstart', () => {
    dispatch({ type: 'SPEECH_START' });
    session.onSpeechStart();
  });
  useSpeechRecognitionEvent('speechend', () => {
    dispatch({ type: 'SPEECH_END' });
    session.onSpeechEnd();
  });
  useSpeechRecognitionEvent('volumechange', (event) => {
    dispatch({ type: 'VOLUME', level: (event.value + 2) / 12 });
  });
  useSpeechRecognitionEvent('result', (event) => {
    session.onResult(event.results[0]?.transcript ?? '', event.isFinal);
  });
  useSpeechRecognitionEvent('error', (event) => {
    session.onError(event.error);
    micState();
  });

  /**
   * Asks for the mic, picks the language from Settings (Roman Urdu -> ur-PK, Punjabi -> pa-PK
   * when the phone has it) and opens the session. Returns a message when it could not start.
   */
  const start = async (shopLanguage: string | undefined, shortAnswer: boolean): Promise<string | null> => {
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) return describeRecognitionError('not-allowed', 'ur-PK').message ?? 'Mic ki ijazat nahi.';
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      return describeRecognitionError('service-not-allowed', 'ur-PK').message ?? 'Is phone par awaaz pehchanna mumkin nahi.';
    }

    await canRecognizeOnDevice(); // warms the answer onDeviceKnown() gives when the session starts

    const wantsPunjabi = /punjabi|panjabi/i.test(shopLanguage ?? '');
    const supported = wantsPunjabi
      ? await ExpoSpeechRecognitionModule.getSupportedLocales({})
          .then((r) => r.locales)
          .catch(() => [] as string[])
      : [];
    const choice = pickRecognitionLanguage(shopLanguage, supported);
    if (choice.fellBack) {
      dispatch({ type: 'MESSAGE', text: 'Is phone par Punjabi awaaz pehchanne ki language nahi hai. Urdu use ho rahi hai.' });
    }

    // while a question is open the answer is one short sentence: no need to wait for "bas"
    session.begin(choice.lang, shortAnswer);
    return null;
  };

  return { session, start };
}
