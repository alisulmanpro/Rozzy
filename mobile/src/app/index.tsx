import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useServices } from '@/data/ServicesProvider';
import { fontSizes, fontWeights, fonts, makeStyles, spacing, voicePalette } from '@/shared/theme';
import { useSessionActions } from '@/state/useSessionActions';
import { useSessionStore } from '@/state/sessionStore';

export default function SplashScreen() {
  const session = useSessionActions();
  const checked = useSessionStore((s) => s.checked);
  const accountId = useSessionStore((s) => s.accountId);
  const shop = useSessionStore((s) => s.shop);

  const { telemetry } = useServices();
  const styles = useStyles();
  useEffect(() => {
    StatusBar.setStyle('light');

    return () => {
      StatusBar.setStyle('dark');
    };
  }, []);

  useEffect(() => {
    if (checked) return;

    let isMounted = true;

    void session.check()
      .then(() => {
        if (isMounted) {
          telemetry.track('app_start', {
            ms: Math.round(performance.now()),
          });
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to restore session:', error);

        if (isMounted) {
          useSessionStore.getState().setSession(null, null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [checked, session, telemetry]);

  if (checked) {
    return (
      <Redirect
        href={
          !accountId ? '/login' :
          shop ? '/home' : '/shop-setup'
        }
      />
    );
  }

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
