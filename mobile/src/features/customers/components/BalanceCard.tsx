import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Text, View } from 'react-native';

import { balanceLabel } from '@/domain/customerLedger';
import { formatPaisa } from '@/domain/money';
import type { CustomerRecord } from '@/domain/records';
import { Button } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';

export default function BalanceCard({ customer, onPay }: { customer: CustomerRecord; onPay: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const owes = customer.outstandingPaisa;
  const amount = formatPaisa(Math.abs(owes));

  return (
    <View style={styles.card}>
      <View accessible accessibilityLabel={`${balanceLabel(owes)}: ${amount}`}>
        <Text style={[styles.label, owes < 0 && styles.labelGood, owes === 0 && styles.labelZero]}>{balanceLabel(owes)}</Text>
        <Text style={[styles.amount, owes <= 0 && styles.amountGood]}>{amount}</Text>
      </View>
      <View style={styles.phoneRow}>
        <Ionicons name="call-outline" size={18} color={colors.violetLink} />
        <Text style={styles.phone}>{customer.phone || 'Phone number nahi diya'}</Text>
      </View>
      <Button label="Payment Wasool Karein" onPress={onPay} />
    </View>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderCard,
    padding: spacing.xl,
    gap: spacing.md,
    ...shadows.card,
  },
  label: { color: colors.orangeText, fontFamily: fonts.body, fontSize: fontSizes.body, fontWeight: fontWeights.medium },
  labelGood: { color: colors.successText },
  labelZero: { color: colors.textSecondary },
  amount: { color: colors.orangeText, fontFamily: fonts.heading, fontSize: fontSizes.display, fontWeight: fontWeights.bold },
  amountGood: { color: colors.successText },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  phone: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body },
}));
