import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { router } from 'expo-router';

import { BillCard, Card, EmptyState, ErrorState, LoadingList, Screen } from '@/shared/ui';
import { useDataVersion } from '@/state/dataVersion';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';
import { formatPaisa } from '@/domain/money';
import { useServices } from '@/data/ServicesProvider';
import type { DashboardSummary } from '@/domain/records';

const logoSource = require('../../../assets/rozzy-logo.png');

export default function HomeScreen() {
  const services = useServices();
  const styles = useStyles();
  const { colors } = useTheme();
  const [shopName, setShopName] = useState('');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        if (active) setLoadError(error instanceof Error ? error.message : 'Dashboard ki maloomat load nahi ho sakin.');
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
          <ErrorState title="Dashboard load nahi ho saka" message={loadError} onRetry={loadDashboard} />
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
        <View style={styles.header}>
          <Image source={logoSource} style={styles.logo} />
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Assalam o Alaikum</Text>
            <Text style={styles.shopName}>{shopName}</Text>
          </View>
        </View>

        <Card style={styles.saleCard}>
          <Text style={styles.saleLabel} accessibilityLabel={`Aaj ki sale ${formatPaisa(summary.saleTotalPaisa)}`}>Aaj ki sale</Text>
          <Text style={styles.saleTotal}>
            {formatPaisa(summary.saleTotalPaisa)}
          </Text>

          <View style={styles.statsRow}>
            <View style={[styles.statChip, styles.statChipViolet]}>
              <Text style={[styles.statLabel, styles.statLabelViolet]}>
                Bills
              </Text>
              <Text style={styles.statValue}>{summary.billCount}</Text>
            </View>

            <Pressable
              onPress={() => router.push('/customers')}
              accessibilityRole="button"
              accessibilityLabel="Udhaar baqi"
              style={({ pressed }) => [
                styles.statChip,
                styles.statChipOrange,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.statLabel, styles.statLabelOrange]}>
                Udhaar baqi
              </Text>
              <Text style={styles.statValue}>
                {formatPaisa(summary.udhaarTotalPaisa)}
              </Text>
            </Pressable>
          </View>
        </Card>

        <Pressable
          onPress={() => router.push('/bill')}
          accessibilityRole="button"
          accessibilityLabel="Naya bill banayein"
          style={({ pressed }) => [
            styles.newBillButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="mic" size={26} color={colors.textOnAccent} />
          <Text style={styles.newBillLabel}>Naya Bill</Text>
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pichle bills</Text>
          <Pressable
            onPress={() => router.navigate('/bills')}
            accessibilityRole="button"
            accessibilityLabel="Saare bills dekhein"
            hitSlop={12}
          >
            <Text style={styles.sectionLink}>Sab dekhein</Text>
          </Pressable>
        </View>

        <View style={styles.billList}>
          {summary.recentBills.length > 0 ? (
            summary.recentBills.map((bill) => (
              <BillCard key={bill.id} bill={bill} />
            ))
          ) : (
            <EmptyState icon="receipt-outline" title="Abhi koi bill nahi" message="Naya bill banane ke baad woh yahan nazar aayega." />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  content: { gap: 0, paddingBottom: spacing.xxl },
  stateContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  logo: { borderRadius: radii.sm, height: 44, width: 44 },
  headerText: { flex: 1, gap: 1 },
  greeting: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  shopName: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge + 2,
    fontWeight: fontWeights.semibold,
  },
  saleCard: { borderRadius: radii.xxl, gap: 14, marginTop: spacing.xl, padding: spacing.xl },
  saleLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.medium,
  },
  saleTotal: { color: colors.ink, fontFamily: fonts.heading, fontSize: 36, fontWeight: fontWeights.bold },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  statChip: { borderRadius: radii.md, flex: 1, gap: 2, padding: spacing.md },
  statChipViolet: { backgroundColor: colors.violetTint },
  statChipOrange: { backgroundColor: colors.orangeTint },
  statLabel: { fontFamily: fonts.body, fontSize: 12 },
  statLabelViolet: { color: colors.violetDeep },
  statLabelOrange: { color: colors.orangeText },
  statValue: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge + 4,
    fontWeight: fontWeights.semibold,
  },

  newBillButton: {
    alignItems: 'center',
    backgroundColor: colors.violet,
    borderRadius: radii.xl,
    flexDirection: 'row',
    gap: spacing.md,
    height: 64,
    justifyContent: 'center',
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    elevation: 10,
    shadowColor: colors.violet,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
  },

  newBillLabel: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input + 2,
    fontWeight: fontWeights.semibold,
  },
  pressed: { opacity: 0.85 },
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
