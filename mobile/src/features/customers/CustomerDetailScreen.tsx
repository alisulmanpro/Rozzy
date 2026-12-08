/**
 * One customer: balance, udhaar/payment history, and "Payment Wasool Karein".
 * Task 7: words and checks in domain/customerLedger, parts in ./components.
 * Task 8: reloads when customer data changes (data versions), not on every focus.
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import type { CustomerLedgerEntry, CustomerRecord } from '@/domain/records';
import { useDataVersion } from '@/state/dataVersion';
import { EmptyState, ErrorState, IconButton, LoadingList, Screen } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

import BalanceCard from './components/BalanceCard';
import LedgerList from './components/LedgerList';
import PaymentSheet from './components/PaymentSheet';

type Loaded = { customer: CustomerRecord | null; entries: CustomerLedgerEntry[] };

export default function CustomerDetailScreen({ customerId }: { customerId?: string }) {
  const styles = useStyles();
  const { customers } = useServices();
  const version = useDataVersion('customers');
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    if (!customerId) return;
    Promise.all([customers.getById(customerId), customers.ledger(customerId)])
      .then(([customer, entries]) => {
        if (!active) return;
        setData({ customer, entries });
        setError('');
      })
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : 'Customer details load nahi ho sakin.'));
    return () => {
      active = false;
    };
  }, [customerId, customers, version, retry]);

  const reload = useCallback(() => setRetry((n) => n + 1), []);
  const customer = data?.customer ?? null;

  return (
    <Screen>
      <View style={styles.topBar}>
        <IconButton icon="chevron-back" size={24} label="Wapas" onPress={() => router.back()} />
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {customer?.name || 'Customer details'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!customerId || error ? (
          <ErrorState message={error || 'Customer ID nahi mila.'} onRetry={customerId ? reload : undefined} />
        ) : !data ? (
          <LoadingList rows={3} />
        ) : !customer ? (
          <EmptyState icon="person-outline" title="Customer nahi mila" actionLabel="Wapas jayein" onAction={() => router.back()} />
        ) : (
          <>
            <BalanceCard customer={customer} onPay={() => setPaying(true)} />
            <Text style={styles.section} accessibilityRole="header">
              Udhaar aur payment history
            </Text>
            <LedgerList entries={data.entries} />
          </>
        )}
      </ScrollView>

      {customer ? <PaymentSheet customer={customer} visible={paying} onClose={() => setPaying(false)} onSaved={reload} /> : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  title: { flex: 1, color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.heading, fontWeight: fontWeights.bold },
  content: { padding: spacing.xl, gap: spacing.md },
  section: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold, marginTop: spacing.sm },
}));
