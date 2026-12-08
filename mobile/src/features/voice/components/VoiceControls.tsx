import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Pressable, Text, View } from 'react-native';

import { fontWeights, fonts, makeStyles, sizes, voicePalette } from '@/shared/theme';

type Props = {
  mic: { disabled: boolean; listening: boolean; label: string };
  onMic: () => void;
  onKeyboard: () => void;
  onHelp: () => void;
};

/** Keyboard · Mic · Help. Always dark, like the rest of the Voice screen. */
export default function VoiceControls({ mic, onMic, onKeyboard, onHelp }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.controls}>
      <Pressable
        onPress={onKeyboard}
        accessibilityRole="button"
        accessibilityLabel="Likh kar bill banayein"
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}
      >
        <Ionicons name="keypad-outline" size={24} color={voicePalette.controlInk} />
      </Pressable>

      <Pressable
        onPress={onMic}
        disabled={mic.disabled}
        accessibilityRole="button"
        accessibilityLabel={mic.label}
        accessibilityState={{ disabled: mic.disabled, selected: mic.listening }}
        style={({ pressed }) => [styles.mic, mic.listening && styles.recording, pressed && styles.pressed, mic.disabled && styles.disabled]}
      >
        {mic.listening ? <View style={styles.stopSquare} /> : <Ionicons name="mic" size={32} color={voicePalette.text} />}
      </Pressable>

      <Pressable
        onPress={onHelp}
        accessibilityRole="button"
        accessibilityLabel="Madad"
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}
      >
        <Text style={styles.help}>?</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 36,
    paddingHorizontal: 28,
  },
  side: {
    alignItems: 'center',
    backgroundColor: voicePalette.control,
    borderColor: voicePalette.grey,
    borderRadius: 28,
    borderWidth: 1.5,
    height: 56,
    minWidth: sizes.touchTarget,
    justifyContent: 'center',
    width: 56,
  },
  mic: {
    alignItems: 'center',
    backgroundColor: voicePalette.controlInk,
    borderRadius: 38,
    elevation: 12,
    height: 76,
    justifyContent: 'center',
    shadowColor: voicePalette.controlInk,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 26,
    width: 76,
  },
  recording: { backgroundColor: voicePalette.recording },
  disabled: { opacity: 0.6 },
  stopSquare: { backgroundColor: voicePalette.control, borderRadius: 6, height: 24, width: 24 },
  help: { color: voicePalette.controlInk, fontFamily: fonts.heading, fontSize: 20, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.85 },
}));
