import { useState } from 'react';
import { View } from 'react-native';

import { Button, TextField } from '@/shared/ui';
import { makeStyles, spacing } from '@/shared/theme';

/**
 * Task 19: end-to-end tests (Maestro) cannot speak into a microphone. In a build made with
 * EXPO_PUBLIC_E2E=1 (the "e2e" EAS profile only, never staging or production) this box
 * sends a typed sentence through the SAME path a spoken sentence takes (NLU -> questions -> cart).
 */
export default function E2eSentenceBox({ onSentence }: { onSentence: (sentence: string) => void }) {
  const styles = useStyles();
  const [text, setText] = useState('');
  return (
    <View style={styles.box}>
      <TextField label="E2E sentence" value={text} onChangeText={setText} autoCapitalize="none" />
      <Button label="E2E send" onPress={() => onSentence(text.trim())} disabled={!text.trim()} />
    </View>
  );
}

const useStyles = makeStyles(() => ({ box: { gap: spacing.sm, paddingHorizontal: spacing.xl } }));
