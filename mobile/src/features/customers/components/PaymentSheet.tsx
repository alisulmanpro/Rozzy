import { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { useServices } from '@/data/ServicesProvider';
import { balanceShort, checkPayment } from '@/domain/customerLedger';
import { formatPaisa, paisaToInputText } from '@/domain/money';
import type { CustomerRecord, PaymentMethod } from '@/domain/records';
import { Button, SegmentedControl, Sheet, TextField } from '@/shared/ui';
import { fontSizes, fonts, makeStyles, spacing } from '@/shared/theme';

const METHODS: Record<string, PaymentMethod> = { Cash: 'cash', Bank: 'bank', Other: 'other' };
const LABELS: Record<PaymentMethod, string> = { cash: 'Cash', bank: 'Bank', other: 'Other' };

type Props = { customer: CustomerRecord; visible: boolean; onClose: () => void; onSaved: () => void };

/** "Payment Wasool Karein": amount, method, note. Asks first when it becomes advance. */
export default function PaymentSheet({ customer, visible, onClose, onSaved }: Props) {
  const styles = useStyles();
  const { customers } = useServices();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const owes = customer.outstandingPaisa;

  const close = () => {
    if (busyRef.current) return;
    setAmount('');
    setNotes('');
    setMethod('cash');
    setError('');
    onClose();
  };

  const write = async (amountPaisa: number) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      await customers.recordPayment({ customerId: customer.id, amountPaisa, paymentMethod: method, notes: notes.trim() || undefined });
      busyRef.current = false;
      close();
      onSaved();
      Alert.alert('Payment Record Ho Gayi', `${formatPaisa(amountPaisa)} ki payment customer ledger mein darj ho gayi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment record nahi ho saki.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const submit = () => {
    const check = checkPayment(amount, owes);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (check.confirm) {
      Alert.alert('Advance Payment Confirmation', check.confirm, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Jari Rakhein', onPress: () => void write(check.amountPaisa) },
      ]);
      return;
    }
    void write(check.amountPaisa);
  };

  const fill = (paisa: number) => {
    setAmount(paisaToInputText(paisa));
    setError('');
  };

  return (
    <Sheet visible={visible} title="Payment Wasool Karein" onClose={close}>
      <Text style={styles.subtitle}>
        {customer.name} · {balanceShort(owes)}
      </Text>
      <TextField
        label="Wasool shuda raqam (Rs.) *"
        value={amount}
        onChangeText={(v) => {
          setAmount(v.replace(/[^0-9.]/g, ''));
          setError('');
        }}
        placeholder="0"
        keyboardType="numeric"
        autoFocus
        error={error || null}
      />
      {owes > 0 ? (
        <View style={styles.quick}>
          <Button variant="secondary" label={`Poori (${formatPaisa(owes)})`} onPress={() => fill(owes)} style={styles.flex} />
          <Button variant="secondary" label="Aadhi" onPress={() => fill(Math.ceil(owes / 2))} style={styles.flex} />
        </View>
      ) : null}
      <SegmentedControl options={['Cash', 'Bank', 'Other']} value={LABELS[method]} onChange={(v) => setMethod(METHODS[v] ?? 'other')} />
      <TextField
        label="Tafseel / Hawala (optional)"
        value={notes}
        onChangeText={setNotes}
        placeholder="e.g. JazzCash, EasyPaisa, dukan par diya"
        maxLength={200}
      />
      <View style={styles.quick}>
        <Button variant="secondary" label="Cancel" onPress={close} disabled={busy} style={styles.flex} />
        <Button label="Payment Jama Karein" onPress={submit} loading={busy} style={styles.flex} />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  subtitle: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body },
  quick: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
