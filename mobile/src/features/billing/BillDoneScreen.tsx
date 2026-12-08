import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { router, useLocalSearchParams } from 'expo-router';

import Screen from '@/shared/ui/Screen';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';
import { formatPaisa } from '@/domain/money';
import { useServices } from '@/data/ServicesProvider';
import type { BillRecord, CustomerRecord } from '@/domain/records';

import Receipt from './components/Receipt';

export default function BillDoneScreen() {
  const services = useServices();
  const styles = useStyles();
  const { colors } = useTheme();
  const { billId } = useLocalSearchParams<{ billId?: string }>();
  const [bill, setBill] = useState<BillRecord | null>(null);
  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadReceipt() {
      if (!billId || typeof billId !== 'string') {
        setError('Bill ID nahi mila. Receipt load nahi ho sakti.');
        setLoading(false);
        return;
      }

      try {
        const savedBill = await services.bills.getById(billId);
        if (!savedBill) {
          throw new Error('Yeh bill database mein nahi mila.');
        }

        const savedCustomer = savedBill.customer_id
          ? await services.customers.getById(savedBill.customer_id)
          : null;

        if (active) {
          setBill(savedBill);
          setCustomer(savedCustomer);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Receipt load nahi ho saki.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadReceipt();

    return () => {
      active = false;
    };
  }, [billId, services]);

  if (loading) {
    return (
      <Screen>
        <View style={styles.stateContainer}>
          <ActivityIndicator size="large" color={colors.violet} />
          <Text style={styles.stateText}>Receipt load ho rahi hai...</Text>
        </View>
      </Screen>
    );
  }

  if (error || !bill) {
    return (
      <Screen>
        <View style={styles.stateContainer}>
          <Ionicons name="alert-circle-outline" size={42} color={colors.orangeText} />
          <Text style={styles.stateTitle}>Receipt nahi mili</Text>
          <Text style={styles.stateText}>{error || 'Bill available nahi hai.'}</Text>
          <Pressable onPress={() => router.replace('/home')} accessibilityRole="button" style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Home par jayein</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const isCancelled = bill.bill_status === 'cancelled';

  // D4: cancel = stock back, open udhaar reversed, bill kept as "cancelled". Asks first.
  const askCancel = () => {
    if (cancelling) return;

    Alert.alert(
      `Bill #${bill.bill_number} cancel karein?`,
      'Saman ka stock wapas ho jayega aur is bill ka udhaar customer ke khate se hat jayega. Yeh wapas nahi hota.',
      [
        { text: 'Nahi', style: 'cancel' },
        {
          text: 'Haan, cancel karein',
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              const result = await services.bills.cancel(bill.id);
              setBill(result.bill);
              Alert.alert(
                'Bill cancel ho gaya',
                result.refundPaisa > 0
                  ? `Customer ko ${formatPaisa(result.refundPaisa)} wapas karein.`
                  : 'Stock wapas aa gaya.',
              );
            } catch (err) {
              Alert.alert('Cancel nahi hua', err instanceof Error ? err.message : 'Dobara try karein.');
            } finally {
              setCancelling(false);
            }
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.replace('/home')}
          accessibilityRole="button"
          accessibilityLabel="Band karein, home par jayein"
          hitSlop={8}
          style={styles.closeButton}
        >
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
        <Text style={styles.topBarTitle}>Receipt</Text>
      </View>

      <ScrollView
        bounces={false}
        contentContainerStyle={styles.receiptScroll}
        showsVerticalScrollIndicator={false}
      >
          <Receipt bill={bill} customer={customer} />
      </ScrollView>

      <View style={styles.bottomBar}>
        {!isCancelled ? (
          <Pressable
            onPress={askCancel}
            disabled={cancelling}
            accessibilityRole="button"
            accessibilityLabel={`Bill ${bill.bill_number} cancel karein`}
            style={({ pressed }) => [styles.cancelBillButton, pressed && styles.pressed]}
          >
            <Text style={styles.cancelBillLabel}>{cancelling ? 'Cancel ho raha hai...' : 'Bill cancel karein'}</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => router.replace('/bill')}
          accessibilityRole="button"
          accessibilityLabel="Naya bill banayein"
          style={({ pressed }) => [styles.newBillButton, pressed && styles.pressed]}
        >
          <Ionicons name="add-circle-outline" size={21} color={colors.textOnAccent} />
          <Text style={styles.newBillLabel}>Naya bill banayein</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  topBar: { alignItems: 'center', flexDirection: 'row', paddingHorizontal: spacing.md, paddingVertical: 6 },
  closeButton: { alignItems: 'center', height: 48, justifyContent: 'center', width: 48 },
  topBarTitle: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  receiptScroll: { paddingBottom: spacing.xl, paddingHorizontal: spacing.lg, paddingTop: 4 },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.borderCard,
    borderTopWidth: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  cancelBillButton: { alignItems: 'center', height: 48, justifyContent: 'center', marginBottom: spacing.sm },
  cancelBillLabel: {
    color: colors.orangeText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: fontWeights.semibold,
  },
  newBillButton: {
    alignItems: 'center',
    backgroundColor: colors.violet,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 52,
    justifyContent: 'center',
  },
  newBillLabel: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  stateContainer: { alignItems: 'center', flex: 1, gap: spacing.md, justifyContent: 'center', padding: spacing.xl },
  stateTitle: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: fontWeights.bold,
  },
  stateText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body, textAlign: 'center' },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.violet,
    borderRadius: radii.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  primaryButtonText: { color: colors.textOnAccent, fontFamily: fonts.heading, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.85 },
}));
