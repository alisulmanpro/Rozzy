/** The printed-looking receipt of a saved bill (Task 7: split out of BillDoneScreen). */
import { Image, Text, View } from 'react-native';

import { formatPaisa } from '@/domain/money';
import { formatStoredQuantity } from '@/domain/quantity';
import type { BillRecord, CustomerRecord } from '@/domain/records';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing } from '@/shared/theme';

const logoSource = require('../../../../assets/rozzy-logo.png');

function ScallopRow({ position }: { position: 'top' | 'bottom' }) {
  const styles = useStyles();
  return (
    <View style={styles.scallopRow}>
      {Array.from({ length: 26 }, (_, index) => (
        <View
          key={index}
          style={[
            styles.scallopTooth,
            { left: index * 16 - 2 },
            position === 'top' ? styles.scallopToothTop : styles.scallopToothBottom,
          ]}
        />
      ))}
    </View>
  );
}

function formatBillDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function paymentLabel(method: BillRecord['payment_method']) {
  if (method === 'cash') return 'Cash';
  if (method === 'bank') return 'Bank';
  if (method === 'other') return 'Other';
  return 'Not received';
}

export default function Receipt({ bill, customer }: { bill: BillRecord; customer: CustomerRecord | null }) {
  const styles = useStyles();
  const remainingPaisa = Math.max(0, bill.total_paisa - bill.paid_paisa);
  const isCancelled = bill.bill_status === 'cancelled';

  return (
    <View style={styles.receipt}>
      <ScallopRow position="top" />

      <View style={styles.receiptHeader}>
        <Image source={logoSource} style={styles.headerLogo} />
        <Text style={styles.receiptTitle}>{isCancelled ? 'Bill Cancel Hua' : 'Bill Tayyar Hai'}</Text>
        <Text style={styles.receiptMeta}>
          BILL #: {bill.bill_number}
        </Text>
        <Text style={styles.receiptDate}>{formatBillDate(bill.created_at)}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.totalBlock}>
        <Text style={styles.totalAmount}>{formatPaisa(bill.total_paisa)}</Text>
        <Text style={styles.totalLabel}>Kul Raqam</Text>
        <Text style={styles.statusText}>
          {isCancelled
            ? 'Cancelled'
            : bill.payment_status === 'paid'
            ? 'Paid'
            : bill.payment_status === 'partial'
              ? 'Partially Paid'
              : 'Udhaar'}
        </Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.itemsHeader}>
        <Text style={styles.itemsHeaderLabel}>
          ITEMS ({bill.items.length})
        </Text>
      </View>

      <View style={styles.itemsList}>
        {bill.items.map((item, index) => (
          <View
            key={item.id}
            style={[
              styles.receiptItem,
              index < bill.items.length - 1 && styles.receiptItemBorder,
            ]}
          >
            <View style={styles.receiptItemDetails}>
              <Text style={styles.receiptItemName}>{item.product_name}</Text>
              <Text style={styles.receiptItemMeta}>
                {formatStoredQuantity(item.quantity_milli, item.unit)} {item.unit} × {formatPaisa(item.unit_price_paisa)}
              </Text>
            </View>
            <Text style={styles.receiptItemAmount}>
              {formatPaisa(item.line_total_paisa)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.divider} />

      <View style={styles.summaryList}>
        <View style={[styles.summaryRow, styles.summaryRowBorder]}>
          <Text style={styles.summaryLabel}>Subtotal</Text>
          <Text style={styles.summaryValue}>{formatPaisa(bill.subtotal_paisa)}</Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryRowBorder]}>
          <Text style={styles.summaryLabel}>Discount</Text>
          <Text style={styles.summaryValue}>{formatPaisa(bill.discount_paisa)}</Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryRowBorder]}>
          <Text style={styles.summaryLabel}>Customer</Text>
          <Text style={styles.summaryValue}>{customer?.name || 'Walk-in'}</Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryRowBorder]}>
          <Text style={styles.summaryLabel}>Received ({paymentLabel(bill.payment_method)})</Text>
          <Text style={styles.summaryValue}>{formatPaisa(bill.paid_paisa)}</Text>
        </View>
        <View style={styles.summaryRowLast}>
          <Text style={styles.summaryLabel}>Remaining</Text>
          <Text style={[styles.summaryValue, remainingPaisa > 0 && styles.remainingValue]}>
            {formatPaisa(remainingPaisa)}
          </Text>
        </View>
      </View>

      {bill.notes ? (
        <View style={styles.notesBlock}>
          <Text style={styles.summaryLabel}>Notes</Text>
          <Text style={styles.notesText}>{bill.notes}</Text>
        </View>
      ) : null}

      <View style={styles.receiptFooter}>
        <View style={[styles.footerCircle, styles.footerCircleLeft]} />
        <View style={[styles.footerCircle, styles.footerCircleRight]} />
        <Text style={styles.footerText}>
          Rozzy se banaya gaya · Shukriya, phir tashreef laayein
        </Text>
        <Image source={logoSource} style={styles.footerLogo} />
      </View>

      <ScallopRow position="bottom" />
    </View>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  receipt: {
    backgroundColor: colors.surface,
    borderRadius: 4,
    elevation: 4,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
  },
  scallopRow: { height: 12, overflow: 'hidden', position: 'relative' },
  scallopTooth: { backgroundColor: colors.background, borderRadius: 6, height: 12, position: 'absolute', width: 12 },
  scallopToothTop: { top: -6 },
  scallopToothBottom: { top: 6 },
  receiptHeader: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: 22, paddingTop: spacing.xl },
  headerLogo: { borderRadius: radii.sm, height: 44, width: 44 },
  receiptTitle: { color: colors.ink, fontFamily: fonts.heading, fontSize: 24, fontWeight: fontWeights.bold },
  receiptMeta: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.bold,
    letterSpacing: 0.3,
    marginTop: 4,
  },
  receiptDate: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
  divider: { backgroundColor: colors.borderCard, height: 1, marginHorizontal: 22 },
  totalBlock: { alignItems: 'center', gap: 6, paddingHorizontal: 22, paddingVertical: spacing.xl },
  totalAmount: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 34,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.5,
  },
  totalLabel: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  statusText: {
    color: colors.violetDeep,
    fontFamily: fonts.heading,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },
  itemsHeader: { paddingHorizontal: 22, paddingTop: spacing.md + 2 },
  itemsHeaderLabel: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: fontWeights.bold,
    letterSpacing: 0.6,
  },
  itemsList: { paddingHorizontal: 22 },
  receiptItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  receiptItemBorder: { borderBottomColor: colors.divider, borderBottomWidth: 1 },
  receiptItemDetails: { flex: 1, gap: 2 },
  receiptItemName: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  receiptItemMeta: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
  receiptItemAmount: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  summaryList: { paddingHorizontal: 22 },
  summaryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
  },
  summaryRowBorder: { borderBottomColor: colors.divider, borderBottomWidth: 1 },
  summaryRowLast: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.xl,
    paddingTop: spacing.lg,
  },
  summaryLabel: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge },
  summaryValue: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge },
  remainingValue: { color: colors.orangeText, fontWeight: fontWeights.semibold },
  notesBlock: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    gap: spacing.xs,
    marginHorizontal: 22,
    paddingVertical: spacing.md,
  },
  notesText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body },
  receiptFooter: {
    alignItems: 'center',
    backgroundColor: colors.receiptFooter,
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    position: 'relative',
  },
  footerCircle: {
    backgroundColor: colors.background,
    borderRadius: 10,
    height: 20,
    position: 'absolute',
    top: -10,
    width: 20,
  },
  footerCircleLeft: { left: -10 },
  footerCircleRight: { right: -10 },
  footerText: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 12,
    paddingHorizontal: spacing.xl,
    textAlign: 'center',
  },
  footerLogo: { borderRadius: 8, height: 28, width: 28 },
}));

