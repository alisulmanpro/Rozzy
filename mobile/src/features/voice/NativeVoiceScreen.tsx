/**
 * Rozzy voice billing (needs a dev/production build: native speech recognition).
 * Task 7/8: this file only puts the parts together.
 *   - domain/voice/voiceMachine.ts: what phase the screen is in, and the texts it shows
 *   - hooks/useRecognition: the mic and the bill session
 *   - hooks/useVoiceTurn: sentence -> NLU -> questions -> new item -> cart store
 *   - hooks/useAssistantVoice: Rozzy talking back
 * Voice picking moved to Settings › Developer.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useServices } from '@/data/ServicesProvider';
import {
  initialVoiceState,
  micButton,
  voiceDetailText,
  voiceIsActive,
  voiceReducer,
  voiceStatusText,
} from '@/domain/voice/voiceMachine';
import { isRtlText } from '@/domain/text';
import { Badge, IconButton } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, voicePalette } from '@/shared/theme';

import CustomItemSheet from './components/CustomItemSheet';
import E2eSentenceBox from './components/E2eSentenceBox';
import EnergyCore from './components/EnergyCore';
import VoiceControls from './components/VoiceControls';
import { useAssistantVoice } from './hooks/useAssistantVoice';
import { useRecognition } from './hooks/useRecognition';
import { useVoiceTurn } from './hooks/useVoiceTurn';

const HELP_TEXT =
  'Center microphone button dabayein aur bolna shuru karein. Maslan: "Do kilo cheeni aur aik litre doodh". Bill poora ho jaye to "bas" bolein ya 3 second chup rahein.';

export default function NativeVoiceScreen() {
  const styles = useStyles();
  const { shops, telemetry } = useServices();
  const [state, dispatch] = useReducer(voiceReducer, initialVoiceState);
  const [language, setLanguage] = useState('Roman Urdu');
  const mounted = useRef(true);

  const { speak, stopSpeaking } = useAssistantVoice(dispatch, mounted);
  const turn = useVoiceTurn(dispatch, speak, mounted);
  const { session, start } = useRecognition(dispatch, (sentence) => void turn.handleSentence(sentence));

  /** Mic, voice and anything waiting all stop. B10: back used to leave the mic and voice running. */
  const stopEverything = useCallback(() => {
    turn.reset();
    session.dispose();
    stopSpeaking();
    dispatch({ type: 'STOP' });
    // turn and session are stable for the screen's life
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    mounted.current = true;
    shops
      .getActive()
      .then((shop) => {
        if (mounted.current && shop?.language) setLanguage(shop.language);
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
      stopEverything();
    };
  }, [shops, stopEverything]);

  const pressMic = async () => {
    // tapping while it listens = "that is the whole bill"
    if (state.phase === 'listening' || session.isOpen) {
      session.finish();
      return;
    }
    if (micButton(state).disabled) return;

    dispatch({ type: 'PRESS_START' });
    telemetry.track('voice_started');
    try {
      const shop = await shops.getActive().catch(() => null);
      if (shop?.language) setLanguage(shop.language);
      const problem = await start(shop?.language, turn.hasOpenQuestion());
      if (problem && mounted.current) dispatch({ type: 'START_FAILED', message: problem });
    } catch {
      if (mounted.current) dispatch({ type: 'START_FAILED', message: 'Voice recognition start nahi ho saki. Dobara koshish karein.' });
    }
  };

  const close = () => {
    stopEverything();
    router.back();
  };

  const typeInstead = () => {
    // items already said stay in the cart
    stopEverything();
    router.navigate('/bill');
  };

  const status = voiceStatusText(state);

  return (
    <LinearGradient colors={voicePalette.gradient} locations={[0, 0.55, 1]} style={styles.flex}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.flex}>
        <View style={styles.topBar}>
          <IconButton icon="close" size={24} label="Band karein" onPress={close} style={styles.close} />
          <Text style={styles.title} accessibilityRole="header">
            Rozzy AI
          </Text>
          <Badge label={language} />
        </View>

        <Text style={styles.hint}>Abhi mic dabayein aur Rozzy se baat karein</Text>

        <ScrollView bounces={false} contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false}>
          <EnergyCore audioLevel={state.assistantSpeaking ? 0.65 : state.audioLevel} isListening={voiceIsActive(state)} />

          {/* TalkBack hears every status change (Task 10) */}
          <Text style={styles.status} accessibilityLiveRegion="polite" accessibilityRole="text">
            {status}
          </Text>

          <View style={styles.transcript} accessible accessibilityLabel={`Rozzy: ${voiceDetailText(state)}`}>
            <Text style={styles.transcriptLabel}>VOICE TRANSCRIPT</Text>
            <Text style={[styles.transcriptText, isRtlText(voiceDetailText(state)) && styles.rtl]}>{voiceDetailText(state)}</Text>
            {state.heardRaw ? <Text style={styles.heardRaw}>Phone ne suna: {state.heardRaw}</Text> : null}
          </View>
        </ScrollView>

        {process.env.EXPO_PUBLIC_E2E === '1' ? <E2eSentenceBox onSentence={(s) => void turn.handleSentence(s)} /> : null}

        <VoiceControls
          mic={micButton(state)}
          onMic={() => void pressMic()}
          onKeyboard={typeInstead}
          onHelp={() => dispatch({ type: 'MESSAGE', text: HELP_TEXT })}
        />
      </SafeAreaView>

      <CustomItemSheet
        visible={turn.custom.form !== null}
        initial={turn.custom.form?.draft ?? null}
        spokenName={turn.custom.form?.spokenName ?? null}
        error={turn.custom.error}
        busy={turn.custom.busy}
        onSubmit={(draft) => void turn.custom.submit(draft)}
        onCancel={() => void turn.custom.cancel()}
      />
    </LinearGradient>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  close: { marginLeft: -spacing.sm },
  title: { color: voicePalette.text, fontFamily: fonts.heading, fontSize: fontSizes.input, fontWeight: fontWeights.semibold },
  hint: { color: voicePalette.textSoft, fontFamily: fonts.body, fontSize: fontSizes.caption, marginTop: 10, textAlign: 'center' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.xl },
  status: {
    color: voicePalette.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: fontWeights.bold,
    marginTop: spacing.md,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  transcript: {
    backgroundColor: voicePalette.panel,
    borderColor: voicePalette.panelBorder,
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: 6,
    marginHorizontal: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    alignSelf: 'stretch',
  },
  transcriptLabel: { color: voicePalette.textFaint, fontFamily: fonts.body, fontSize: 12, fontWeight: fontWeights.semibold },
  transcriptText: { color: voicePalette.text, fontFamily: fonts.body, fontSize: fontSizes.input, fontWeight: fontWeights.medium, lineHeight: 25 },
  rtl: { fontFamily: fonts.urdu, lineHeight: 36, writingDirection: 'rtl', textAlign: 'right' },
  heardRaw: { color: voicePalette.textFaint, fontFamily: fonts.urdu, fontSize: 13, lineHeight: 28, textAlign: 'right' },
}));
