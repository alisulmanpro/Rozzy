import { useEventSync } from '@/shared/hooks/useEventSync';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';

import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { NotoNastaliqUrdu_400Regular } from '@expo-google-fonts/noto-nastaliq-urdu/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { useFonts } from 'expo-font';
import * as Network from 'expo-network';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { ServicesProvider, useServices } from '@/data/ServicesProvider';
import { loadFlags, refreshFlags } from '@/data/featureFlags';
import { reportCrash, startCrashReporting } from '@/data/telemetry/crashReporter';
import { ErrorBoundary, OfflineBanner } from '@/shared/ui';
import { useSessionStore } from '@/state/sessionStore';
import { fonts, makeStyles, ThemeProvider, useTheme } from '@/shared/theme';

// B19: keep the native splash up until fonts and the database are ready (no fixed 2.5 s wait)
void SplashScreen.preventAutoHideAsync().catch(() => {});

/** Root: theme (light/dark from the phone), services (DI), crash guard, fonts, database. */
export default function RootLayout() {
  return (
    <ThemeProvider>
      <ServicesProvider>
        <CrashGuard>
          <AppShell />
        </CrashGuard>
      </ServicesProvider>
    </ThemeProvider>
  );
}

/** ErrorBoundary that also reports the crash (Task 16): counted as an event, and sent to Sentry when it is on. */
function CrashGuard({ children }: { children: ReactNode }) {
  const { telemetry } = useServices();
  return (
    <ErrorBoundary
      onError={(error) => {
        telemetry.track('app_crash');
        void telemetry.flush();
        reportCrash(error);
      }}
    >
      {children}
    </ErrorBoundary>
  );
}

/** Starts crash reporting when the shopkeeper has not opted out, and sends the event buffer every 30 s. */
function useMonitoring() {
  const { telemetry } = useServices();
  const { cloud } = useServices();
  // Task 20: feature flags. The saved answer first, then the server's.
  useEffect(() => {
    void loadFlags().then(refreshFlags);
  }, []);

  // Task 17: sync in the background. Quietly, on wifi (a sync can be big; "Abhi sync karein" works on any network).
  useEffect(() => {
    const run = async () => {
      try {
        const status = await cloud.status();
        if (!status.enabled) return;
        const net = await Network.getNetworkStateAsync();
        if (net.isConnected && net.type !== Network.NetworkStateType.CELLULAR) await cloud.syncNow();
      } catch {
        // offline or the server is away: the next round tries again
      }
    };
    void run();
    const timer = setInterval(() => void run(), 5 * 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [cloud]);

  useEffect(() => {
    let active = true;
    void telemetry.isEnabled().then((on) => {
      if (active && on) startCrashReporting();
    });
    const timer = setInterval(() => void telemetry.flush(), 30_000);
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && void telemetry.flush());
    return () => {
      active = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [telemetry]);
}

function AppShell() {
  const checked = useSessionStore((s) => s.checked);
  const accountId = useSessionStore((s) => s.accountId);
  const shop = useSessionStore((s) => s.shop);

  const hasAccount = checked && !!accountId;
  const hasShop = hasAccount && !!shop;

  useMonitoring();
  useEventSync();
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const { database } = useServices();
  const [loaded, fontError] = useFonts([
    {
      fontFamily: 'Poppins',
      fontDefinitions: [
        { path: Poppins_500Medium, weight: 500 },
        { path: Poppins_600SemiBold, weight: 600 },
        { path: Poppins_700Bold, weight: 700 },
      ],
    },
    {
      fontFamily: 'Inter',
      fontDefinitions: [
        { path: Inter_400Regular, weight: 400 },
        { path: Inter_500Medium, weight: 500 },
        { path: Inter_600SemiBold, weight: 600 },
      ],
    },
    {
      fontFamily: fonts.urdu,
      fontDefinitions: [{ path: NotoNastaliqUrdu_400Regular, weight: 400 }],
    },
  ]);

  const [databaseReady, setDatabaseReady] = useState(false);
  const [databaseError, setDatabaseError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    database
      .open()
      .then(() => mounted && setDatabaseReady(true))
      .catch((error: unknown) => {
        if (mounted) setDatabaseError(error instanceof Error ? error.message : 'Unable to initialize local database.');
      });
    return () => {
      mounted = false;
    };
  }, [database]);

  const ready = (loaded || !!fontError) && (databaseReady || !!databaseError);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (fontError || databaseError) {
    return (
      <View style={styles.center} accessibilityRole="alert">
        <Text style={styles.errorTitle}>{fontError ? 'Fonts load nahi ho sake' : 'Database shuru nahi ho saka'}</Text>
        <Text style={styles.errorMessage}>{fontError?.message ?? databaseError}</Text>
      </View>
    );
  }

  if (!loaded || !databaseReady) {
    return (
      <View style={styles.center} accessible accessibilityLabel="Rozzy tayyar ho raha hai">
        <ActivityIndicator size="large" color={colors.violet} />
        <Text style={styles.loadingText}>Preparing ROZZY...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <OfflineBanner />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />

        <Stack.Protected guard={checked && !hasAccount}>
          <Stack.Screen name="login" />
        </Stack.Protected>

        <Stack.Protected guard={hasAccount && !hasShop}>
          <Stack.Screen name="shop-setup" />
        </Stack.Protected>

        <Stack.Protected guard={hasShop}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="bill" options={{ presentation: 'card' }} />
          <Stack.Screen name="bill-done" options={{ presentation: 'card' }} />
          <Stack.Screen name="item-edit" options={{ presentation: 'transparentModal' }} />
          <Stack.Screen name="voice" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile" />
          <Stack.Screen name="add-product" options={{ presentation: 'card' }} />
          <Stack.Screen name="add-customer" />
          <Stack.Screen name="customers/index" />
          <Stack.Screen name="customers/[id]" />
          <Stack.Screen name="dev/gallery" />
          <Stack.Screen name="dev/database" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  loadingText: { marginTop: 12, color: colors.textCaption, fontFamily: fonts.body },
  errorTitle: { fontSize: 18, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  errorMessage: { marginTop: 10, color: colors.textCaption, textAlign: 'center' },
}));
