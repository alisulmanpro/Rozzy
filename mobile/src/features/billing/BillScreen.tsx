/**
 * Naya Bill (manual billing). Task 7: this file only puts the parts together.
 * The cart lives in state/cartStore (voice adds to it too), totals and checks in
 * domain/billTotals, saving in useBillSave, and each section is its own component.
 */
import { useEffect, useMemo } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { billTotals } from '@/domain/billTotals';
import { formatPaisa } from '@/domain/money';
import { ensureCartDraftSync } from '@/state/cartDraftSync';
import { useCartStore } from '@/state/cartStore';
import { Button, IconButton, Screen } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

import BillSummary from './components/BillSummary';
import CartLineCard from './components/CartLineCard';
import CustomerPicker from './components/CustomerPicker';
import PaymentSection from './components/PaymentSection';
import ProductPicker from './components/ProductPicker';
import { useBillStyles } from './components/billStyles';
import { useBillSave } from './useBillSave';

export default function BillScreen() {
  const styles = useStyles();
  const shared = useBillStyles();
  const { cartDraft } = useServices();
  const cart = useCartStore();

  // Bring back the cart from before the app was killed, and keep it saved (Task 6).
  useEffect(() => {
    void ensureCartDraftSync(cartDraft);
  }, [cartDraft]);

  const totals = useMemo(
    () =>
      billTotals({
        items: cart.items,
        discount: cart.discount,
        paidAmount: cart.paidAmount,
        paymentType: cart.paymentType,
      }),
    [cart.items, cart.discount, cart.paidAmount, cart.paymentType],
  );
  const { saving, save } = useBillSave(totals);
  const empty = cart.items.length === 0;

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <IconButton icon="chevron-back" size={24} label="Wapas" onPress={() => router.back()} />
            <View style={styles.flex}>
              <Text style={styles.title} accessibilityRole="header">
                Naya Bill
              </Text>
              <Text style={shared.meta}>Manual billing</Text>
            </View>
            <IconButton icon="mic" variant="filled" label="Bol kar items add karein" onPress={() => router.push('/voice')} />
          </View>

          <ProductPicker onAdd={cart.addProduct} />

          <View style={shared.divider} />
          <Text style={shared.sectionTitle} accessibilityRole="header">
            Bill items ({cart.items.length})
          </Text>
          {empty ? (
            <Text style={shared.muted}>Products list se items add karein, ya mic daba kar bolein.</Text>
          ) : (
            <View style={shared.list}>
              {cart.items.map((item, index) => (
                <CartLineCard
                  key={item.key}
                  item={item}
                  lineTotal={totals.preview.lineTotals[index]}
                  onChange={(field, value) => cart.updateItem(item.key, field, value)}
                  onRemove={() => cart.removeItem(item.key)}
                />
              ))}
            </View>
          )}

          <View style={shared.divider} />
          <CustomerPicker selected={cart.customer} onSelect={cart.setCustomer} />

          <View style={shared.divider} />
          <PaymentSection
            paymentType={cart.paymentType}
            paidAmount={cart.paidAmount}
            paymentMethod={cart.paymentMethod}
            paidPaisa={totals.paidPaisa}
            onType={cart.setPaymentType}
            onPaid={cart.setPaidAmount}
            onMethod={cart.setPaymentMethod}
          />

          <View style={shared.divider} />
          <BillSummary totals={totals} discount={cart.discount} onDiscount={cart.setDiscount} />
        </ScrollView>

        <View style={styles.footer}>
          <Button
            label={`Bill save karein · ${formatPaisa(totals.totalPaisa)}`}
            onPress={save}
            loading={saving}
            disabled={empty}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  content: { paddingBottom: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.heading, fontWeight: fontWeights.bold },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderCard,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
}));
