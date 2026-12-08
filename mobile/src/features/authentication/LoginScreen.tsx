import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fontSizes, fonts, makeStyles } from '@/shared/theme';
import PrimaryButton from '@/shared/ui/PrimaryButton';
import { useSessionActions } from '@/state/useSessionActions';

/**
 * Task 11 / D3: Rozzy v1 has no accounts. The shop lives on this phone, so there is
 * nothing to verify. The old fake phone + OTP step is gone on purpose: a login that
 * checks nothing only looks secure. See docs/SECURITY.md.
 */
export default function LoginScreen() {
  const session = useSessionActions();
  const styles = useStyles();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const openShop = async () => {
    setError('');
    setBusy(true);
    try {
      // B16: opens the shop that is already on this phone, never a new empty one
      const shop = await session.login();
      router.replace(shop ? '/home' : '/shop-setup');
    } catch {
      setError('Dukaan ka data load nahi ho saka. Dobara try karein.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.content}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>R</Text>
          </View>
          <Text style={styles.brand}>Rozzy</Text>
          <Text style={styles.urdu}>روزی</Text>

          <Text style={styles.heading}>Dukaan ka hisaab, apni awaaz se</Text>
          <Text style={styles.description}>
            Aapka sara data isi phone par mehfooz hai. Is ke liye number ya code ki zarurat nahi.
          </Text>

          <PrimaryButton label="Dukaan kholein" onPress={() => void openShop()} loading={busy} />

          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        </View>
        <Text style={styles.footer}>Dukaan ka smart saathi</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, paddingHorizontal: 24 },
  content: { flex: 1, justifyContent: 'center' },
  logo: {
    width: 64, height: 64, borderRadius: 18,
    backgroundColor: colors.navy, alignItems: 'center',
    justifyContent: 'center', alignSelf: 'center',
  },
  logoText: { color: colors.textOnAccent, fontFamily: fonts.heading, fontSize: 36, fontWeight: '700' },
  brand: {
    textAlign: 'center', color: colors.ink,
    fontFamily: fonts.heading, fontSize: 30, fontWeight: '700', marginTop: 10,
  },
  urdu: { textAlign: 'center', color: colors.violet, fontSize: 22, marginBottom: 42 },
  heading: { color: colors.ink, fontFamily: fonts.heading, fontSize: 22, fontWeight: '600', marginBottom: 10 },
  description: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 15, lineHeight: 23, marginBottom: 28 },
  error: { color: colors.coral, fontFamily: fonts.body, fontSize: 13, marginTop: 14 },
  footer: {
    textAlign: 'center', color: colors.textCaption,
    fontFamily: fonts.body, fontSize: fontSizes.caption, paddingBottom: 20,
  },
}));
