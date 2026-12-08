/**
 * Saving the bill (Task 7: logic out of the screen).
 * B14: the cart's clientBillId makes a double save return the same bill.
 * The lock is a ref, so a second tap in the same frame sees it at once.
 */
import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { cartCreateBillItem } from '@/domain/cart';
import { buildTrainingSample } from '@/domain/scrub';
import { voiceEditStats } from '@/domain/telemetry';
import { checkBill, lowStockMessage, type BillTotals } from '@/domain/billTotals';
import { useCartStore } from '@/state/cartStore';

export function useBillSave(totals: BillTotals) {
  const { bills, telemetry } = useServices();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const write = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);

    try {
      const cart = useCartStore.getState();
      const bill = await bills.create({
        items: cart.items.map(cartCreateBillItem),
        customerId: cart.customer?.id ?? null,
        discountPaisa: totals.discountPaisa,
        paidPaisa: totals.paidPaisa,
        paymentMethod: totals.paidPaisa > 0 ? cart.paymentMethod : null,
        clientBillId: cart.clientBillId,
      });

      // accuracy metric: of the lines voice made, how many were changed or removed (no names, no text)
      const stats = voiceEditStats(cart.items, cart.voiceRemoved);
      telemetry.track('bill_saved', stats);
      if (stats.voice_items > 0) telemetry.track('item_edited_after_voice', stats);

      // data flywheel: the sentence + the bill the shopkeeper really made, only with consent and without names/phones
      if (cart.heard.length > 0) {
        void telemetry.isTrainingConsent().then((yes) => {
          if (!yes) return;
          const sample = buildTrainingSample(
            cart.heard,
            cart.items.map((i) => ({ productName: i.product.name, quantity: i.quantity, unit: i.unit, price: i.price })),
            cart.customer ? [cart.customer.name] : [],
          );
          if (sample) void telemetry.sendTrainingSample(sample);
        }).catch(() => {});
      }

      // createBill deleted the draft in the same transaction; start the next bill empty
      cart.reset();
      router.replace({ pathname: '/bill-done', params: { billId: bill.id } });
    } catch (err) {
      Alert.alert('Bill save nahi hua', err instanceof Error ? err.message : 'Koi masla aa gaya. Dobara try karein.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const save = () => {
    if (savingRef.current) return;
    const { items, customer } = useCartStore.getState();
    const check = checkBill(items, totals, customer !== null);

    if (!check.ok) {
      Alert.alert(check.title, check.message);
      return;
    }

    if (check.lowStock.length > 0) {
      Alert.alert('Stock Kam Hai', lowStockMessage(check.lowStock), [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Haan, Save Karein', onPress: () => void write() },
      ]);
      return;
    }

    void write();
  };

  return { saving, save };
}
