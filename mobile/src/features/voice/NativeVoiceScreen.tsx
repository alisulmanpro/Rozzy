import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Badge from '@/shared/components/Badge';
import EnergyCore from './components/EnergyCore';
import VoiceTestingPanel from './components/VoiceTestingPanel';
import CustomItemSheet from './components/CustomItemSheet';
import { parseSentence } from '@/api';
import { createProduct, listProducts } from '@/core/database/repositories/productRepository';
import { getActiveShop } from '@/core/database/repositories/shopRepository';
import { setPendingCartItems, clearPendingCartItems, type PendingCartItem } from '@/shared/utils/pendingCartBridge';
import { buildPendingItem, describePendingItem } from '@/shared/utils/voiceCart';
import {
  customItemToProductInput,
  draftFromSpoken,
  type CustomItemDraft,
} from '@/shared/utils/customItem';
import type { ParsedItem } from '@/types';
import {
  answerQuestion,
  nextStep,
  retryMessage,
  startTurn,
  type TurnState,
} from './clarificationQueue';
import { describeRecognitionError } from './voiceErrors';
import { BillSession } from './billSession';
import { pickRecognitionLanguage } from './voiceSession';
import { pickVoice } from './voiceTts';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  spacing,
} from '@/shared/theme';

/** The voice the shopkeeper picked in the voice panel (kept from before). */
const SELECTED_VOICE_KEY = 'rozzy:selected-female-voice';
/** If the phone's text-to-speech says nothing for this long, show the text and carry on. */
const TTS_START_TIMEOUT_MS = 6000;

export default function VoiceScreen() {
  const [isStarting, setIsStarting] = useState(false);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false);
  const [isProcessingNlu, setIsProcessingNlu] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  // What the phone really heard when it was in Urdu script (shown small under the Roman text)
  const [heardRaw, setHeardRaw] = useState('');
  const [message, setMessage] = useState('');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | null>(null);
  const [languageLabel, setLanguageLabel] = useState('Roman Urdu');

  // "Custom item banao" form: what was said that is not in the shop, plus the items that did match
  const [customItem, setCustomItem] = useState<{
    item: ParsedItem;
    spokenName: string | null;
    staged: PendingCartItem[];
    draft: CustomItemDraft;
  } | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customBusy, setCustomBusy] = useState(false);

  const mountedRef = useRef(true);
  // Goes up every time everything is stopped, so an answer that comes back late is thrown away.
  const epochRef = useRef(0);
  const isProcessingRef = useRef(false);
  // The bill is added to the Bill screen's cart: its items must not be cleared when this screen closes.
  const committedRef = useRef(false);

  // The sentence that is waiting for answers (which product? haan / nahi), see clarificationQueue.ts
  const turnRef = useRef<TurnState | null>(null);

  const voiceRef = useRef<Speech.Voice | null>(null);
  const voiceLookedUpRef = useRef(false);
  const ttsWatchRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = (ref: { current: ReturnType<typeof setTimeout> | null }) => {
    if (ref.current) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  // One bill session: everything said until "bas", 3 seconds of silence or the stop tap (see billSession.ts)
  const [session] = useState(
    () =>
      new BillSession(
        {
          start: (lang) =>
            ExpoSpeechRecognitionModule.start({
              lang,
              interimResults: true,
              continuous: true,
              maxAlternatives: 1,
              volumeChangeEventOptions: {
                enabled: true,
                intervalMillis: 100,
              },
            }),
          stop: () => ExpoSpeechRecognitionModule.stop(),
          abort: () => ExpoSpeechRecognitionModule.abort(),
        },
        {
          onTranscript: () => {},
          onMessage: () => {},
          onSentence: () => {},
        },
      ),
  );

  /**
   * Stops the microphone, the voice and everything waiting, and clears the pending bill items
   * (unless they were already handed to the Bill screen). B10: the back button used to leave
   * the microphone and the voice running.
   */
  const stopEverything = useCallback((keepCart = false) => {
    epochRef.current += 1;

    session.dispose();
    clearTimer(ttsWatchRef);

    turnRef.current = null;
    isProcessingRef.current = false;
    setIsProcessingNlu(false);
    setIsAssistantSpeaking(false);
    setIsRecognizing(false);
    setIsSpeaking(false);
    setAudioLevel(0);

    Speech.stop();
    if (!keepCart && !committedRef.current) void clearPendingCartItems();
  }, [session]);

  useEffect(() => {
    mountedRef.current = true;
    committedRef.current = false;

    return () => {
      mountedRef.current = false;
      stopEverything();
    };
  }, [stopEverything]);

  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      try {
        const [savedVoiceId, shop] = await Promise.all([
          AsyncStorage.getItem(SELECTED_VOICE_KEY),
          getActiveShop().catch(() => null),
        ]);

        if (cancelled) return;
        if (shop?.language) setLanguageLabel(shop.language);
        if (!savedVoiceId) return;

        const availableVoices = await Speech.getAvailableVoicesAsync();
        const savedVoice = availableVoices.find((voice) => voice.identifier === savedVoiceId);

        if (!cancelled && savedVoice) {
          voiceRef.current = savedVoice;
          setSelectedVoiceId(savedVoice.identifier);
        }
      } catch {
        // Saved voice restore is optional; manual selection remains available.
      }
    };

    void restore();

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Says the text out loud. The text is ALWAYS shown too, so if the phone has no working
   * text-to-speech the shopkeeper still reads it (B12), and the flow carries on.
   */
  const speak = async (text: string, onFinish?: () => void, show = true) => {
    if (!mountedRef.current) return;
    if (show) setMessage(text);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimer(ttsWatchRef);
      if (mountedRef.current) onFinish?.();
    };

    const couldNotSpeak = () => {
      if (mountedRef.current) {
        setIsAssistantSpeaking(false);
        setAudioLevel(0);
        setMessage(`${text}\n\n(Rozzy ki awaaz play nahi ho saki, isliye likh kar dikhaya hai.)`);
      }
      finish();
    };

    try {
      let voice = voiceRef.current;

      if (!voice && !voiceLookedUpRef.current) {
        const voices = await Speech.getAvailableVoicesAsync();
        voiceLookedUpRef.current = true;
        voice = pickVoice(voices, null);
        voiceRef.current = voice;
      }

      if (!mountedRef.current) return;

      // some phones never answer when they have no speech engine: do not wait for ever
      clearTimer(ttsWatchRef);
      ttsWatchRef.current = setTimeout(couldNotSpeak, TTS_START_TIMEOUT_MS);

      Speech.speak(text, {
        ...(voice ? { voice: voice.identifier } : {}),
        language: voice?.language ?? 'ur-PK',
        pitch: 1,
        rate: 0.9,
        onStart: () => {
          clearTimer(ttsWatchRef);
          if (!mountedRef.current) return;
          setIsAssistantSpeaking(true);
          setAudioLevel(0.65);
        },
        onDone: () => {
          if (mountedRef.current) {
            setIsAssistantSpeaking(false);
            setAudioLevel(0);
          }
          finish();
        },
        onStopped: () => {
          clearTimer(ttsWatchRef);
          if (!mountedRef.current) return;
          setIsAssistantSpeaking(false);
          setAudioLevel(0);
        },
        onError: couldNotSpeak,
      });
    } catch {
      couldNotSpeak();
    }
  };

  /** Shows the "Custom item banao" form for something that is not in the shop. */
  const openCustomItem = async (
    spoken: ParsedItem,
    staged: PendingCartItem[],
    intro: string,
    spokenName: string | null = spoken.surface?.trim() || null,
  ) => {
    setCustomError(null);
    setCustomItem({ item: spoken, spokenName, staged, draft: draftFromSpoken(spoken, spokenName) });
    await speak(intro);
  };

  /** Puts the items into the bill screen's cart and goes there. */
  const finishWithItems = async (items: PendingCartItem[], text: string) => {
    if (items.length > 0) {
      committedRef.current = false;
      await setPendingCartItems(items);
    }

    await speak(
      text,
      items.length > 0
        ? () => {
            committedRef.current = true;
            router.navigate('/bill');
          }
        : undefined,
    );
  };

  const submitCustomItem = async (draft: CustomItemDraft) => {
    if (!customItem || customBusy) return;

    const result = customItemToProductInput(draft, customItem.spokenName);
    if (!result.ok) {
      setCustomError(result.error);
      return;
    }

    setCustomBusy(true);
    setCustomError(null);

    try {
      const product = await createProduct(result.input);
      // the quantity, unit and price that were said are used for the new product too
      const pending = buildPendingItem(product, customItem.item);
      const items = pending ? [...customItem.staged, pending] : customItem.staged;
      setCustomItem(null);

      await finishWithItems(
        items,
        pending
          ? `${describePendingItem(pending)} bill mein shaamil kar diya.`
          : `${product.name} ban gaya. Bill screen par quantity daal kar add karein.`,
      );
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Item nahi ban saka. Dobara koshish karein.');
    } finally {
      setCustomBusy(false);
    }
  };

  const cancelCustomItem = async () => {
    const staged = customItem?.staged ?? [];
    setCustomItem(null);
    setCustomError(null);

    await finishWithItems(
      staged,
      staged.length > 0
        ? 'Baqi items bill mein shaamil kar diye hain. Bill screen par check karein.'
        : 'Theek hai, item chhor diya.',
    );
  };

  /** Asks the next question, opens the new-item form, or adds the bill (see clarificationQueue.ts). */
  const continueTurn = async (turn: TurnState) => {
    const step = nextStep(turn);

    if (step.kind === 'ask') {
      turnRef.current = turn;
      await speak(step.message);
      return;
    }

    turnRef.current = null;

    if (step.kind === 'custom') {
      await openCustomItem(step.item, turn.staged, step.message, step.spokenName);
    } else if (step.kind === 'done') {
      await finishWithItems(step.items, step.message);
    } else {
      await speak(step.message);
    }
  };

  /**
   * Sends the sentence of one bill session through the NLU, product matching and the cart bridge.
   * While a question is open, the sentence is the answer to it instead.
   */
  const processFinalTranscript = async (sentence: string) => {
    if (!sentence.trim() || isProcessingRef.current) return;

    const epoch = epochRef.current;
    const isStale = () => !mountedRef.current || epoch !== epochRef.current;

    isProcessingRef.current = true;
    setIsProcessingNlu(true);

    try {
      const open = turnRef.current;

      if (open) {
        // the shopkeeper is answering "haan / nahi / which one?": no NLU call needed
        const { turn, understood } = answerQuestion(open, sentence);

        if (!understood) {
          await speak(retryMessage(open));
          return;
        }

        await continueTurn(turn);
        return;
      }

      setMessage('NLU process ho raha hai…');

      const parseResult = await parseSentence(sentence);
      if (isStale()) return;

      if (!parseResult.items || parseResult.items.length === 0) {
        await speak('Koi cheez samajh nahi aayi. Baraye meherbani dobara batayein.');
        return;
      }

      const catalogue = await listProducts('');
      if (isStale()) return;

      await continueTurn(startTurn(parseResult.items, catalogue));
    } catch (err) {
      if (isStale()) return;

      const errMsg = err instanceof Error ? err.message : 'NLU backend tak rasai nahi ho saki.';
      setMessage(`Masla: ${errMsg}. Likh kar bill banayein.`);
      await speak('NLU backend se rabta nahi ho saka. Likh kar bill banayein.', undefined, false);
    } finally {
      // a newer run may already be going: only the run that is still current resets the flags
      if (epoch === epochRef.current) {
        isProcessingRef.current = false;
        if (mountedRef.current) setIsProcessingNlu(false);
      }
    }
  };

  // The session sends its sentence to the newest processFinalTranscript
  const latestProcess = useRef(processFinalTranscript);
  useEffect(() => {
    latestProcess.current = processFinalTranscript;
  });

  useEffect(() => {
    session.setCallbacks({
      onTranscript: (text, raw) => {
        setTranscript(text);
        setHeardRaw(raw);
      },
      onMessage: setMessage,
      onSentence: (sentence) => {
        void latestProcess.current(sentence);
      },
    });
  }, [session]);

  // "recognizing" stays on while the session is open, also in the short moment the phone listens again
  useSpeechRecognitionEvent('start', () => {
    session.onStart();
    setIsRecognizing(session.isOpen);
  });

  useSpeechRecognitionEvent('end', () => {
    session.onEnd();
    setIsRecognizing(session.isOpen);
    setIsSpeaking(false);
    setAudioLevel(0);
  });

  useSpeechRecognitionEvent('speechstart', () => {
    setIsSpeaking(true);
    session.onSpeechStart();
  });

  useSpeechRecognitionEvent('speechend', () => {
    setIsSpeaking(false);
    setAudioLevel(0);
    session.onSpeechEnd();
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    const normalized = Math.max(
      0,
      Math.min(1, (event.value + 2) / 12),
    );

    setAudioLevel(normalized);
  });

  useSpeechRecognitionEvent('result', (event) => {
    session.onResult(event.results[0]?.transcript ?? '', event.isFinal);
  });

  useSpeechRecognitionEvent('error', (event) => {
    session.onError(event.error);
    setIsRecognizing(session.isOpen);
    setIsSpeaking(false);
    setAudioLevel(0);
  });

  const handleMicrophonePress = async () => {
    if (isStarting || isAssistantSpeaking || isProcessingNlu) return;

    // tapping the mic while it listens = "that is the whole bill"
    if (isRecognizing || session.isOpen) {
      session.finish();
      return;
    }

    setIsStarting(true);
    setMessage('');
    setTranscript('');
    setHeardRaw('');
    setAudioLevel(0);

    try {
      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();

      if (!mountedRef.current) return;

      if (!permission.granted) {
        setMessage(describeRecognitionError('not-allowed', 'ur-PK').message ?? '');
        return;
      }

      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setMessage(describeRecognitionError('service-not-allowed', 'ur-PK').message ?? '');
        return;
      }

      // The language comes from Settings (B12): Roman Urdu -> ur-PK, Punjabi -> pa-PK when the phone has it
      const shop = await getActiveShop().catch(() => null);
      const wantsPunjabi = /punjabi|panjabi/i.test(shop?.language ?? '');
      const supported = wantsPunjabi
        ? await ExpoSpeechRecognitionModule.getSupportedLocales({})
            .then((result) => result.locales)
            .catch(() => [] as string[])
        : [];
      const choice = pickRecognitionLanguage(shop?.language, supported);

      if (!mountedRef.current) return;

      if (shop?.language) setLanguageLabel(shop.language);
      if (choice.fellBack) {
        setMessage('Is phone par Punjabi awaaz pehchanne ki language nahi hai. Urdu use ho rahi hai.');
      }

      // while a question is open the answer is one short sentence: no need to wait for "bas"
      session.begin(choice.lang, turnRef.current !== null);
    } catch {
      setMessage('Voice recognition start nahi ho saki. Dobara koshish karein.');
    } finally {
      setIsStarting(false);
    }
  };

  // Back button / hardware back also run stopEverything (see the effect above) when this screen closes.
  const handleClose = () => {
    stopEverything();
    router.back();
  };

  const handleKeyboard = () => {
    // typing instead: items that were already added by voice stay for the Bill screen
    stopEverything(true);
    router.navigate('/bill');
  };

  const statusText = isStarting
    ? 'Microphone tayyar ho raha hai…'
    : isProcessingNlu
      ? 'Rozzy NLU samajh rahi hai…'
      : isAssistantSpeaking
        ? 'Main jawab de rahi hoon…'
        : isSpeaking
          ? 'Main sun rahi hoon…'
          : isRecognizing
            ? 'Aapki awaaz ka intezar hai…'
            : transcript
              ? 'Awaaz samajh aa gayi'
              : 'Bolne ke liye button dabayein';

  // while it listens, the words matter more than an old message
  const detailText = (isRecognizing && transcript) || message || (
    transcript ||
    (isRecognizing
      ? 'Aap bolna shuru karein. Main sun rahi hoon.'
      : 'Center button dabayein aur bolna shuru karein.')
  );

  return (
    <LinearGradient
      colors={['#020014', '#080522', '#10082F']}
      locations={[0, 0.55, 1]}
      style={styles.gradient}
    >
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable
            onPress={handleClose}
            accessibilityLabel="Band karein"
            hitSlop={8}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={24} color={colors.white} />
          </Pressable>

          <Text style={styles.title}>Rozzy AI</Text>
          <Badge label={languageLabel} />
        </View>

        <Text style={styles.hint}>
          {'Abhi mic dabayein aur Rozzy se baat karein'}
        </Text>

        <ScrollView
          bounces={false}
          contentContainerStyle={styles.middle}
          showsVerticalScrollIndicator={false}
        >
          <EnergyCore
            audioLevel={isAssistantSpeaking ? 0.65 : audioLevel}
            isListening={
              (isRecognizing && isSpeaking) || isAssistantSpeaking || isProcessingNlu
            }
          />

          <Text style={styles.listening}>{statusText}</Text>

          <View style={styles.transcript}>
            <Text style={styles.transcriptLabel}>
              VOICE TRANSCRIPT
            </Text>
            <Text style={styles.transcriptText}>
              {detailText}
            </Text>
            {heardRaw ? (
              <Text style={styles.heardRaw}>Phone ne suna: {heardRaw}</Text>
            ) : null}
          </View>

          <VoiceTestingPanel
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={(voice) => {
              voiceRef.current = voice;
              setSelectedVoiceId(voice.identifier);
              setMessage(`Rozzy ki voice select ho gayi: ${voice.name}`);

              void AsyncStorage.setItem(
                SELECTED_VOICE_KEY,
                voice.identifier,
              ).catch(() => {
                setMessage('Voice selection save nahi ho saki.');
              });
            }}
          />
        </ScrollView>

        <View style={styles.controls}>
          <Pressable
            onPress={handleKeyboard}
            accessibilityLabel="Likh kar bataein"
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="keypad-outline" size={24} color={colors.ink} />
          </Pressable>

          <Pressable
            onPress={handleMicrophonePress}
            disabled={isStarting || isAssistantSpeaking || isProcessingNlu}
            accessibilityLabel={
              isRecognizing ? 'Listening band karein' : 'Baat shuru karein'
            }
            style={({ pressed }) => [
              styles.stopButton,
              isRecognizing && styles.recordingButton,
              pressed && styles.pressed,
              (isStarting || isAssistantSpeaking || isProcessingNlu) && styles.disabledButton,
            ]}
          >
            {isRecognizing ? (
              <View style={styles.stopSquare} />
            ) : (
              <Ionicons name="mic" size={32} color={colors.white} />
            )}
          </Pressable>

          <Pressable
            onPress={() =>
              setMessage(
                'Center microphone button dabayein aur bolna shuru karein. Maslan: "Do kilo cheeni aur aik litre doodh". Bill poora ho jaye to "bas" bolein ya 3 second chup rahein.',
              )
            }
            accessibilityLabel="Madad"
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.helpLabel}>?</Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <CustomItemSheet
        visible={customItem !== null}
        initial={customItem?.draft ?? null}
        spokenName={customItem?.spokenName ?? null}
        error={customError}
        busy={customBusy}
        onSubmit={(draft) => void submitCustomItem(draft)}
        onCancel={() => void cancelCustomItem()}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  closeButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  title: {
    color: colors.white,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: fontWeights.semibold,
  },
  hint: {
    color: '#B9B3E8',
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    marginTop: 10,
    textAlign: 'center',
  },
  middle: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.xl,
  },
  listening: {
    color: colors.white,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: fontWeights.bold,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  transcript: {
    backgroundColor: 'rgba(22, 18, 58, 0.92)',
    borderColor: 'rgba(135, 111, 220, 0.35)',
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: 6,
    marginHorizontal: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
  },
  transcriptLabel: {
    color: '#AFA6E8',
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: fontWeights.semibold,
  },
  transcriptText: {
    color: colors.white,
    fontFamily: fonts.body,
    fontSize: fontSizes.input,
    fontWeight: fontWeights.medium,
    lineHeight: 25,
  },
  heardRaw: {
    color: '#AFA6E8',
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
  },
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 36,
    paddingHorizontal: 28,
  },
  controlButton: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.borderInput,
    borderRadius: 28,
    borderWidth: 1.5,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  stopButton: {
    alignItems: 'center',
    backgroundColor: colors.ink,
    borderRadius: 38,
    elevation: 12,
    height: 76,
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 26,
    width: 76,
  },
  recordingButton: {
    backgroundColor: colors.coral,
  },
  disabledButton: {
    opacity: 0.6,
  },
  stopSquare: {
    backgroundColor: colors.white,
    borderRadius: 6,
    height: 24,
    width: 24,
  },
  helpLabel: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 20,
    fontWeight: fontWeights.semibold,
  },
  pressed: {
    opacity: 0.85,
  },
});
