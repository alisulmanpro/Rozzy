import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import type { Voice } from 'expo-speech';

import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, voicePalette } from '@/shared/theme';

type VoiceTestingPanelProps = {
  selectedVoiceId: string | null;
  onSelectVoice: (voice: Voice) => void;
};

export default function VoiceTestingPanel({
  selectedVoiceId,
  onSelectVoice,
}: VoiceTestingPanelProps) {
  const styles = useStyles();
  const [voices, setVoices] = useState<Voice[]>([]);
  const [loading, setLoading] = useState(true);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchVoices = async (): Promise<Voice[]> => {
    const availableVoices = await Speech.getAvailableVoicesAsync();

    return availableVoices
      .filter((voice) => /^ur(?:[-_]|$)/i.test(voice.language))
      .sort((a, b) => {
      const aPreferred = /^(ur|hi)(-|$)/i.test(a.language);
      const bPreferred = /^(ur|hi)(-|$)/i.test(b.language);

      return Number(bPreferred) - Number(aPreferred);
    });
  };

  useEffect(() => {
    let active = true;

    void fetchVoices()
      .then((sortedVoices) => {
        if (active) setVoices(sortedVoices);
      })
      .catch(() => {
        if (active) setError('Phone ki available voices load nahi ho sakin.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      Speech.stop();
    };
  }, []);

  const refreshVoices = async () => {
    setLoading(true);
    setError('');

    try {
      setVoices(await fetchVoices());
    } catch {
      setError('Phone ki available voices load nahi ho sakin.');
    } finally {
      setLoading(false);
    }
  };

  const playSample = (voice: Voice) => {
    Speech.stop();
    setPlayingVoice(voice.identifier);
    setError('');

    Speech.speak(
      'السلام علیکم۔ جی بولیں، سن رہی ہوں۔ کیا نیا بل بنانا ہے؟ آپ کا بل بارہ سو ساٹھ روپے کا بن گیا ہے۔',
      {
        voice: voice.identifier,
        language: voice.language,
        rate: 0.9,
        pitch: 1,
        onDone: () => setPlayingVoice(null),
        onStopped: () => setPlayingVoice(null),
        onError: () => {
          setPlayingVoice(null);
          setError('Is voice ka sample play nahi ho saka.');
        },
      },
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Voice Testing</Text>
      <Text style={styles.description}>
        Phone par installed voices sun kar Rozzy ki female voice identify karein.
      </Text>

      {loading ? (
        <Text style={styles.info}>Voices load ho rahi hain…</Text>
      ) : (
        <>
          <Text style={styles.count}>
            {voices.length} available voices
          </Text>

          {voices.length === 0 ? (
            <Text style={styles.info}>Koi voice available nahi mili.</Text>
          ) : (
            <ScrollView
              style={styles.list}
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {voices.map((voice) => {
                const preferred = /^(ur|hi)(-|$)/i.test(voice.language);
                const playing = playingVoice === voice.identifier;

                return (
                  <View key={voice.identifier} style={styles.voiceRow}>
                    <View style={styles.voiceDetails}>
                      <Text style={styles.voiceName}>{voice.name}</Text>
                      <Text style={styles.voiceMeta}>
                        {voice.language} · {voice.quality}
                      </Text>
                      {preferred && (
                        <Text style={styles.preferred}>Urdu / Hindi</Text>
                      )}
                    </View>

                    <View style={styles.actions}>
                      <Pressable
                        onPress={() => playSample(voice)}
                        style={[
                          styles.playButton,
                          playing && styles.playingButton,
                        ]}
                      >
                        <Text style={styles.playText}>
                          {playing ? 'Playing…' : 'Test'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => onSelectVoice(voice)}
                        style={[
                          styles.selectButton,
                          selectedVoiceId === voice.identifier &&
                            styles.selectedButton,
                        ]}
                      >
                        <Text style={styles.playText}>
                          {selectedVoiceId === voice.identifier
                            ? 'Selected'
                            : 'Select'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </>
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}

      <Pressable onPress={refreshVoices} style={styles.refreshButton}>
        <Text style={styles.refreshText}>Refresh voice list</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  container: {
    backgroundColor: voicePalette.panel,
    borderColor: voicePalette.panelBorderStrong,
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
  },
  heading: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: fontWeights.bold,
  },
  description: { color: voicePalette.textSoft, fontFamily: fonts.body, fontSize: fontSizes.caption, lineHeight: 20 },
  count: { color: voicePalette.lilac, fontFamily: fonts.body, fontSize: fontSizes.small },
  info: { color: colors.textOnAccent, fontFamily: fonts.body, fontSize: fontSizes.body },
  list: { maxHeight: 320 },
  voiceRow: {
    alignItems: 'center',
    borderBottomColor: voicePalette.panelBorderSoft,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  voiceDetails: { flex: 1, gap: 4 },
  actions: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  selectButton: {
    backgroundColor: voicePalette.dim,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedButton: { backgroundColor: colors.success },
  voiceName: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: fontWeights.semibold,
  },
  voiceMeta: { color: voicePalette.textSoft, fontFamily: fonts.body, fontSize: fontSizes.caption },
  preferred: {
    color: voicePalette.accentSoft,
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: fontWeights.semibold,
  },
  playButton: {
    backgroundColor: colors.violet,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  playingButton: { backgroundColor: colors.success },
  playText: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },
  error: { color: voicePalette.dangerSoft, fontFamily: fonts.body, fontSize: fontSizes.caption },
  refreshButton: {
    alignItems: 'center',
    borderColor: voicePalette.textFaint,
    borderRadius: radii.pill,
    borderWidth: 1,
    padding: spacing.md,
  },
  refreshText: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },
}));
