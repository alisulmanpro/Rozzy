import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Text, View } from 'react-native';

import { formatDateTime, ledgerTitle } from '@/domain/customerLedger';
import { formatPaisa } from '@/domain/money';
import type { CustomerLedgerEntry } from '@/domain/records';
import { EmptyState } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';

/** Udhaar (debit, +) and payments (credit, -), newest first. */
export default function LedgerList({ entries }: { entries: CustomerLedgerEntry[] }) {
  const styles = useStyles();
  const { colors } = useTheme();

  if (entries.length === 0) {
    return <EmptyState icon="receipt-outline" title="Abhi koi entry nahi" message="Udhaar ya payment yahan nazar aayegi." />;
  }

  return (
    <View style={styles.list}>
      {entries.map((entry) => {
        const credit = entry.direction === 'credit';
        const amount = `${credit ? '-' : '+'}${formatPaisa(entry.amount_paisa)}`;
        return (
          <View
            key={entry.id}
            style={styles.row}
            accessible
            accessibilityLabel={`${ledgerTitle(entry)}, ${formatDateTime(entry.created_at)}, ${credit ? 'kam hua' : 'barha'} ${formatPaisa(entry.amount_paisa)}`}
          >
            <Ionicons
              name={credit ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
              size={23}
              color={credit ? colors.success : colors.orangeText}
            />
            <View style={styles.details}>
              <Text style={styles.title}>{ledgerTitle(entry)}</Text>
              <Text style={styles.date}>{formatDateTime(entry.created_at)}</Text>
              {entry.notes && entry.entry_type !== 'adjustment' ? <Text style={styles.notes}>{entry.notes}</Text> : null}
            </View>
            <Text style={[styles.amount, credit ? styles.credit : styles.debit]}>{amount}</Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCard,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  details: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body, fontWeight: fontWeights.semibold },
  date: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  notes: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
  amount: { fontFamily: fonts.heading, fontSize: fontSizes.body, fontWeight: fontWeights.bold },
  credit: { color: colors.successText },
  debit: { color: colors.orangeText },
}));
