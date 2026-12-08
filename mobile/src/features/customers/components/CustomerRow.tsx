import { Pressable, Text, View } from 'react-native';

import { formatPaisa } from '@/domain/money';
import type { CustomerRecord } from '@/domain/records';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing } from '@/shared/theme';

export function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function balanceWord(paisa: number): string {
  return paisa > 0 ? 'Udhaar' : paisa < 0 ? 'Advance' : 'Bebaak';
}

/** One customer: initials, name, phone, and what they owe (or have in advance). */
export default function CustomerRow({ customer, onPress }: { customer: CustomerRecord; onPress: () => void }) {
  const styles = useStyles();
  const owes = customer.outstandingPaisa;
  const amount = formatPaisa(Math.abs(owes));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${customer.name}, ${balanceWord(owes)} ${amount}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initialsOf(customer.name)}</Text>
      </View>
      <View style={styles.details}>
        <Text style={styles.name}>{customer.name}</Text>
        <Text style={styles.phone}>{customer.phone || 'Phone number nahi diya'}</Text>
      </View>
      <View style={styles.balance}>
        <Text style={[styles.amount, owes <= 0 && styles.good]}>{amount}</Text>
        <Text style={[styles.word, owes <= 0 && styles.good]}>{balanceWord(owes)}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.borderCard,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 72,
  },
  pressed: { opacity: 0.8 },
  avatar: { alignItems: 'center', backgroundColor: colors.violetTint, borderRadius: 24, height: 48, justifyContent: 'center', width: 48 },
  avatarText: { color: colors.violetDeep, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  details: { flex: 1, gap: 2 },
  name: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  phone: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  balance: { alignItems: 'flex-end', gap: 2 },
  amount: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body, fontWeight: fontWeights.semibold },
  word: { color: colors.orangeText, fontFamily: fonts.body, fontSize: 12, fontWeight: fontWeights.semibold },
  good: { color: colors.successText },
}));
