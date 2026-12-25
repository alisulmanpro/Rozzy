import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { router } from 'expo-router';

import { BillCard, EmptyState, ErrorState, LoadingList, Screen } from '@/shared/ui';
import EnergyCore from '@/features/voice/components/EnergyCore';
import LiveVoiceBill from '@/features/billing/components/LiveVoiceBill';
import Receipt from '@/features/billing/components/Receipt';
import { useAutomaticVoice } from '@/features/voice/hooks/useAutomaticVoice';
import { useDataVersion } from '@/state/dataVersion';
import { fontSizes, fontWeights, fonts, makeStyles, spacing, useTheme } from '@/shared/theme';
import { useServices } from '@/data/ServicesProvider';
import type { DashboardSummary } from '@/domain/records';



export default function HomeScreen() {
  const services = useServices();
  const styles = useStyles();
  const { colors } = useTheme();
  const [shopName, setShopName] = useState('');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const voice = useAutomaticVoice(
    !isLoading && !loadError && Boolean(shopName && summary),
  );

  const savedBill = voice.savedBill;
  const activeBill = voice.phase !== 'standby';

  const voiceStatus = savedBill ? 'Your bill has been saved.' : {
    starting: 'Preparing your assistant...',
    listening: voice.phase === 'standby'
      ? 'Say "Hello Rozzy"'
      : 'Listening to you...',
    processing: 'Understanding your request...',
    speaking: 'ROZZY is speaking...',
    success: 'Bill created successfully!',
    paused: 'Voice paused. Check your bills before restarting.',
    'voice-required': 'Select a female Urdu voice in Settings.',
    unavailable: 'Voice recognition is unavailable.',
    stopped: 'Assistant on standby.',
  }[voice.status];

  // Task 8: read again only when bills, customers or the shop changed (or on pull / retry)
  const bills = useDataVersion('bills');
  const customersVersion = useDataVersion('customers');
  const shopVersion = useDataVersion('shop');
  const [reloadCount, setReloadCount] = useState(0);
  const loadDashboard = useCallback(() => setReloadCount((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    services.shops
      .getActive()
      .then(async (shop) => {
        if (!shop) {
          router.replace('/shop-setup');
          return;
        }
        const data = await services.dashboard.summary();
        if (!active) return;
        setShopName(shop.name);
        setSummary(data);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load your bills.');
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [services, bills, customersVersion, shopVersion, reloadCount]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboard();
  };

  if (isLoading) {
    return (
      <Screen edges={['top']}>
        <View style={styles.stateContainer}>
          <LoadingList rows={4} />
        </View>
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen edges={['top']}>
        <View style={styles.stateContainer}>
          <ErrorState title="Unable to load dashboard" message={loadError} onRetry={loadDashboard} />
        </View>
      </Screen>
    );
  }

  if (!shopName || !summary) {
    return null;
  }

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.violet}
            colors={[colors.violet]}
          />
        }
      >
        <View style={styles.assistant}>
          <EnergyCore
            audioLevel={voice.audioLevel}
            isListening={voice.isListening}
            mode={
              savedBill || voice.status === 'success' ? 'success'
                : voice.status === 'speaking' ? 'speaking'
                : voice.status === 'processing' && voice.phase !== 'standby' ? 'processing'
                : voice.isListening && voice.phase !== 'standby' ? 'listening'
                : 'idle'
            }
          />
          <Text style={styles.assistantTitle}>
            {savedBill
              ? 'Bill Created Successfully!'
              : activeBill
                ? 'Creating Your Bill'
                : 'Hello, I’m ROZZY'}
          </Text>
          {!activeBill && !savedBill && (
            <Text style={styles.assistantSubtitle}>
              Your AI voice assistant for fast and hands-free billing.
            </Text>
          )}
          <Text style={styles.preview}>{voiceStatus}</Text>
        </View>

        {savedBill ? (
          <View style={styles.successReceipt}>
            <Receipt bill={savedBill} customer={null} />
            <Text style={styles.returnHint}>
              Preparing for your next bill...
            </Text>
          </View>
        ) : activeBill ? (
          <LiveVoiceBill
            items={voice.items}
            totalPaisa={voice.totalPaisa}
            phase={voice.phase}
          />
        ) : (
          <>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Previous Bills</Text>
          <Pressable
            onPress={() => router.navigate('/bills')}
            accessibilityRole="button"
            accessibilityLabel="View all bills"
            hitSlop={12}
          >
            <Text style={styles.sectionLink}>View All</Text>
          </Pressable>
        </View>

        <View style={styles.billList}>
          {summary.recentBills.length > 0 ? (
            summary.recentBills.map((bill) => (
              <BillCard key={bill.id} bill={bill} showDate />
            ))
          ) : (
            <EmptyState icon="receipt-outline" title="No bills yet" message="Your bills will appear here." />
          )}
        </View>

          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { gap: spacing.md, paddingBottom: spacing.xxl },
  successReceipt: {
    marginHorizontal: spacing.xl,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  returnHint: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 12,
    textAlign: 'center',
  },
  assistant: { alignItems: 'center', paddingVertical: spacing.md },
  assistantTitle: { color: colors.ink, fontFamily: fonts.heading, fontSize: 22, fontWeight: '600' },
  assistantSubtitle: { color: colors.textCaption, fontFamily: fonts.body, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  preview: { color: colors.textCaption, fontSize: 11, marginTop: 12 },
  stateContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: spacing.xl,
    marginTop: spacing.xxl,
  },

  sectionTitle: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge + 1,
    fontWeight: fontWeights.semibold,
  },

  sectionLink: {
    color: colors.violetLink,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.semibold,
  },
  billList: { gap: 10, marginHorizontal: spacing.xl, marginTop: spacing.md },
}));
