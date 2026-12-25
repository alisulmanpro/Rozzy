/**
 * Settings › Developer (only in a dev build, `__DEV__`). B22: the voice picker used to sit on the
 * real Voice screen; it lives here now. Also opens the components gallery (Task 9).
 */
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import type { Voice } from 'expo-speech';

import VoiceTestingPanel from '@/features/voice/components/VoiceTestingPanel';
import { loadSelectedVoiceId, saveSelectedVoiceId } from '@/features/voice/voicePreference';
import { Button, Card } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing } from '@/shared/theme';

export default function DeveloperCard() {
  const styles = useStyles();
  const [voiceId, setVoiceId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    void loadSelectedVoiceId().then(setVoiceId);
  }, []);

  const pick = (voice: Voice) => {
    setVoiceId(voice.identifier);
    saveSelectedVoiceId(voice.identifier)
      .then(() => setNote(`Rozzy ki voice: ${voice.name}`))
      .catch(() => setNote('Voice save nahi ho saki.'));
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        Developer
      </Text>
      <Button label="Components gallery" variant="secondary" onPress={() => router.push('/dev/gallery')} />
      <Button label="Local database" variant="secondary" onPress={() => router.push('/dev/database')} />
      <VoiceTestingPanel selectedVoiceId={voiceId} onSelectVoice={pick} />
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { borderRadius: radii.xl, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  note: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
}));
