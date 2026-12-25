import { brandColors } from '@/shared/theme/brandColors';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import type { CreateBillItemInput } from '@/domain/records';
import type { ConversationPhase } from '@/domain/voice/automaticConversation';
import { computeBill } from '@/domain/billing';
import { parseQuantityMilli } from '@/domain/quantity';
import { formatPaisa, rupeesToPaisa } from '@/domain/money';
import { makeStyles, fonts, useTheme } from '@/shared/theme';

type Props = {
  items: readonly CreateBillItemInput[];
  totalPaisa: number;
  phase: ConversationPhase;
};

function getLineTotal(item: CreateBillItemInput): number | null {
  if (!item.unit) return null;

  return computeBill([{
    quantityMilli: parseQuantityMilli(item.quantity, item.unit),
    unit: item.unit,
    pricing: item.lineTotal != null
      ? {
          kind: 'total',
          totalPaisa: rupeesToPaisa(item.lineTotal),
        }
      : {
          kind: 'per_unit',
          pricePaisa: rupeesToPaisa(item.unitPrice ?? 0),
          priceUnit: item.priceUnit ?? item.unit,
        },
  }]).totalPaisa;
}

function formatLineTotal(item: CreateBillItemInput): string {
  const total = getLineTotal(item);
  return total === null ? 'Check unit' : formatPaisa(total);
}

export default function LiveVoiceBill({
  items,
  totalPaisa,
  phase,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  const confirming = phase === 'awaitingConfirmation';
  const saving = phase === 'saving';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {saving
          ? 'Saving Bill'
          : confirming
            ? 'Confirm Your Bill'
            : 'Live Bill'}
      </Text>

      <Text style={styles.subtitle}>
        {saving
          ? 'Please wait...'
          : confirming
            ? 'Review your items before confirming.'
            : 'Your spoken items appear here automatically.'}
      </Text>

      {items.length === 0 && (
        <View style={styles.empty}>
          <Ionicons
            name="receipt-outline"
            size={36}
            color={colors.violet}
          />
          <Text style={styles.subtitle}>
            Tell ROZZY your items, quantities and rates.
          </Text>
        </View>
      )}

      {items.map((item, index) => (
        <View
          key={`${index}-${item.productName}`}
          style={styles.itemCard}
        >
          <View style={styles.iconBox}>
            <Ionicons
              name="cube-outline"
              size={25}
              color={colors.violet}
            />
          </View>

          <View style={styles.details}>
            <Text style={styles.productName}>
              {item.productName}
            </Text>
            <Text style={styles.meta}>
              Quantity: {item.quantity} {item.unit}
            </Text>
            <Text style={styles.meta}>
              {item.lineTotal != null
                ? 'Total price'
                : `${formatPaisa(rupeesToPaisa(item.unitPrice ?? 0))} / ${item.priceUnit ?? item.unit}`}
            </Text>
          </View>

          <View style={styles.amountBox}>
            <Text style={styles.amount}>
              {formatLineTotal(item)}
            </Text>
          </View>
        </View>
      ))}

      <View style={styles.totalCard}>
        <View style={styles.totalRow}>
          <Text style={styles.meta}>
            Items ({items.length})
          </Text>
          <Text style={styles.totalLabel}>Total Amount</Text>
        </View>
        <Text style={styles.total}>
          {formatPaisa(totalPaisa)}
        </Text>
      </View>

      <View style={styles.voiceHint}>
        <Ionicons
          name="mic-outline"
          size={23}
          color={colors.violet}
        />
        <Text style={styles.hintText}>
          {saving
            ? 'Creating your bill...'
            : confirming
              ? 'Say "Haan" if the bill is correct and full cash is received.'
              : items.length
                ? 'Add more items or say "Bill banao".'
                : 'Listening for your order...'}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  container: {
    marginHorizontal: 20,
    gap: 12,
    paddingBottom: 20,
  },
  title: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 23,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: 'center',
  },
  empty: {
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.borderCard,
    borderWidth: 1,
    borderRadius: 20,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 3,
    shadowColor: colors.violet,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  iconBox: {
    backgroundColor: colors.violetTint,
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    flex: 1,
    gap: 4,
  },
  productName: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 16,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  meta: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 12,
  },
  amountBox: {
    backgroundColor: colors.violetTint,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  amount: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
  },
  totalCard: {
    backgroundColor: colors.surface,
    borderColor: colors.borderCard,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 14,
    fontWeight: '600',
  },
  total: {
    color: brandColors.billTotalGreen,
    fontFamily: fonts.heading,
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'right',
  },
  voiceHint: {
    backgroundColor: colors.violetTint,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hintText: {
    flex: 1,
    color: colors.violetDeep,
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '600',
  },
}));
