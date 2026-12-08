import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Text, TextInput, View } from 'react-native';

import { cartLineInput, type CartItem } from '@/domain/cart';
import { formatPaisa, type Paisa } from '@/domain/money';
import { formatQuantity } from '@/domain/quantity';
import { IconButton } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';

import { useBillStyles } from './billStyles';

type Props = {
  item: CartItem;
  lineTotal: Paisa | null;
  onChange: (field: 'quantity' | 'price', value: string) => void;
  onRemove: () => void;
};

/** One line of the bill: quantity, rate, amount, and a warning when stock is short. */
export default function CartLineCard({ item, lineTotal, onChange, onRemove }: Props) {
  const shared = useBillStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const line = cartLineInput(item);
  const short = line !== null && line.quantityMilli > item.product.stockMilli;
  const stock = `${formatQuantity(item.product.stockMilli, item.product.unit)} ${item.product.unit}`;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={shared.name}>{item.product.name}</Text>
        <IconButton icon="trash-outline" color="orangeText" size={19} label={`${item.product.name} bill se hatayein`} onPress={onRemove} />
      </View>
      <View style={styles.inputs}>
        <View style={styles.group}>
          <Text style={shared.label}>Quantity ({item.unit})</Text>
          <TextInput
            value={item.quantity}
            onChangeText={(v) => onChange('quantity', v)}
            keyboardType="decimal-pad"
            style={shared.input}
            accessibilityLabel={`${item.product.name} quantity, ${item.unit}`}
          />
        </View>
        <View style={styles.group}>
          <Text style={shared.label}>Rate (Rs / {item.priceUnit})</Text>
          <TextInput
            value={item.price}
            onChangeText={(v) => onChange('price', v)}
            keyboardType="decimal-pad"
            style={shared.input}
            accessibilityLabel={`${item.product.name} rate, rupay fi ${item.priceUnit}`}
          />
        </View>
        <View style={styles.group} accessible accessibilityLabel={`Amount ${lineTotal === null ? 'ghalat' : formatPaisa(lineTotal)}`}>
          <Text style={shared.label}>Amount</Text>
          <Text style={styles.amount}>{lineTotal === null ? '—' : formatPaisa(lineTotal)}</Text>
        </View>
      </View>
      {short ? (
        <View style={styles.warning} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
          <Text style={styles.warningText}>
            Stock se zyada quantity hai ·{' '}
            {item.product.stockMilli <= 0 ? `Abhi stock available nahi hai (${stock})` : `Available: ${stock}`} (Maangi gayi:{' '}
            {item.quantity || 0} {item.unit})
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCard,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inputs: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  group: { flex: 1 },
  amount: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
    fontWeight: fontWeights.semibold,
    paddingVertical: 12,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.dangerTint,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  warningText: { flex: 1, color: colors.dangerText, fontFamily: fonts.body, fontSize: 12, fontWeight: fontWeights.medium },
}));
