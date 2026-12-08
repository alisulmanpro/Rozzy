import { Text, TextInput, View } from 'react-native';

import type { BillTotals } from '@/domain/billTotals';
import { formatPaisa } from '@/domain/money';
import { fontSizes, fontWeights, fonts, makeStyles, radii, sizes, spacing } from '@/shared/theme';

import { useBillStyles } from './billStyles';

type Props = { totals: BillTotals; discount: string; onDiscount: (text: string) => void };

export default function BillSummary({ totals, discount, onDiscount }: Props) {
  const shared = useBillStyles();
  const styles = useStyles();

  const row = (label: string, value: number, strong = false, warn = false) => (
    <View style={styles.row} accessible accessibilityLabel={`${label} ${formatPaisa(value)}`}>
      <Text style={strong ? styles.totalLabel : styles.label}>{label}</Text>
      <Text style={[strong ? styles.totalValue : styles.value, warn && styles.warn]}>{formatPaisa(value)}</Text>
    </View>
  );

  return (
    <>
      <Text style={shared.sectionTitle} accessibilityRole="header">
        Bill summary
      </Text>
      {row('Subtotal', totals.subtotalPaisa)}
      <View style={styles.row}>
        <Text style={styles.label}>Discount (Rs)</Text>
        <TextInput
          value={discount}
          onChangeText={onDiscount}
          keyboardType="decimal-pad"
          style={[shared.input, styles.discount]}
          accessibilityLabel="Discount, rupay"
        />
      </View>
      {row('Total', totals.totalPaisa, true)}
      {row('Received', totals.paidPaisa)}
      {row('Remaining', totals.outstandingPaisa, false, totals.outstandingPaisa > 0)}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36 },
  label: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body },
  value: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body, fontWeight: fontWeights.medium },
  totalLabel: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.bold },
  totalValue: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  warn: { color: colors.orangeText },
  discount: { width: 120, minHeight: sizes.touchTarget, textAlign: 'right', borderRadius: radii.sm, paddingHorizontal: spacing.sm },
}));
