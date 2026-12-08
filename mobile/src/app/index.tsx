import { useEffect } from 'react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useServices } from '@/data/ServicesProvider';
import { fontSizes, fontWeights, fonts, makeStyles, spacing, voicePalette } from '@/shared/theme';
import { useSessionActions } from '@/state/useSessionActions';

export default function SplashScreen() {
  const session = useSessionActions();
  const { telemetry } = useServices();
  const styles = useStyles();
  useEffect(() => {
    StatusBar.setStyle('light');

    return () => {
      StatusBar.setStyle('dark');
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    // B19: no fixed delay. The native splash stays until fonts + database are ready (_layout.tsx),
    // then this screen checks the saved shop and moves on at once.
    (async () => {
      try {
        const activeShop = await session.check();
        if (!isMounted) return;
        telemetry.track('app_start', { ms: Math.round(performance.now()) });   // JS start until the first screen
        router.replace(activeShop ? '/home' : '/login');
      } catch (error) {
        console.error('Unable to load saved shop:', error);
        if (isMounted) router.replace('/login');
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [session, telemetry]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.center}>
        <Image
          source={require('../../assets/rozzy-logo.png')}
          style={styles.logo}
          accessibilityLabel="Rozzy logo"
        />

        <View style={styles.textBlock}>
          <Text style={styles.name}>Rozzy</Text>
          <Text style={styles.urduName}>روزی</Text>
          <Text style={styles.tagline}>Bolo, bill banao.</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.progressBar} />
        <Text style={styles.footerText}>Dukan ka smart saathi</Text>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  safeArea: { flex: 1, backgroundColor: colors.navy },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  logo: { width: 148, height: 148, borderRadius: 36, ...shadows.logoGlow },
  textBlock: { alignItems: 'center', gap: 6 },
  name: { color: colors.textOnAccent, fontFamily: fonts.heading, fontSize: 40, fontWeight: fontWeights.bold },
  urduName: { fontFamily: fonts.urdu, color: colors.violet, fontSize: 26, lineHeight: 56, writingDirection: 'rtl' },
  tagline: {
    color: voicePalette.splashSoft,
    fontFamily: fonts.body,
    fontSize: fontSizes.input,
    fontWeight: fontWeights.regular,
  },
  footer: { position: 'absolute', bottom: 56, left: 0, right: 0, alignItems: 'center', gap: spacing.md },
  progressBar: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.violet },
  footerText: {
    color: voicePalette.splashFaint,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.regular,
  },
}));
