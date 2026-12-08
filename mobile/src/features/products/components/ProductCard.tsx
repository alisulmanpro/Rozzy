import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Pressable, Text, View } from 'react-native';

import { formatPaisa } from '@/domain/money';
import { formatQuantity } from '@/domain/quantity';
import type { ProductRecord } from '@/domain/records';
import { fontSizes, fontWeights, fonts, makeStyles, radii, sizes, spacing, useTheme } from '@/shared/theme';

/** One product in the Products list, with Edit and Remove. */
export default function ProductCard({
  product,
  onEdit,
  onRemove,
}: {
  product: ProductRecord;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.card}>
      <View style={styles.productRow}>
        <View style={styles.cardDetails}>
          <Text style={styles.cardName}>{product.name}</Text>
          <Text style={styles.cardAliases}>
            {`Bolne ke alfaz: ${product.aliases.join(', ') || 'Koi nahi'}`}
          </Text>
        </View>

        <View style={styles.cardPricing}>
          <Text style={styles.cardPrice}>{formatPaisa(product.pricePaisa)}</Text>
          <Text style={styles.cardUnit}>{`per ${product.unit}`}</Text>
          <Text
            style={[
              styles.cardStock,
              product.stockMilli < 0 && styles.negativeStock,
              product.stockMilli === 0 && styles.zeroStock,
            ]}
          >
            {`Stock: ${formatQuantity(product.stockMilli, product.unit)} ${product.unit}`}
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={`${product.name} edit karein`}
          style={({ pressed }) => [
            styles.editButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="create-outline" size={17} color={colors.violetDeep} />
          <Text style={styles.editLabel}>Edit</Text>
        </Pressable>

        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`${product.name} remove karein`}
          style={({ pressed }) => [
            styles.removeButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="trash-outline" size={17} color={colors.danger} />
          <Text style={styles.removeLabel}>Remove</Text>
        </Pressable>
      </View>
    </View>
  );
}


const useStyles = makeStyles((colors, shadows) => ({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.borderCard,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
  },
  productRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  cardDetails: { flex: 1, gap: 3 },
  cardName: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  cardAliases: { color: colors.textCaption, fontFamily: fonts.body, fontSize: 12 },
  cardPricing: { alignItems: 'flex-end', gap: 2 },
  cardPrice: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  cardUnit: { color: colors.textCaption, fontFamily: fonts.body, fontSize: 12 },
  cardStock: { color: colors.textCaption, fontFamily: fonts.body, fontSize: 11, marginTop: 2 },
  negativeStock: { color: colors.danger, fontWeight: fontWeights.bold },
  zeroStock: { color: colors.orangeText, fontWeight: fontWeights.medium },
  actionsRow: {
    borderTopColor: colors.borderCard,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  editButton: {
    alignItems: 'center',
    backgroundColor: colors.violetTint,
    borderRadius: radii.md,
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    minHeight: sizes.touchTarget,
  },
  editLabel: {
    color: colors.violetDeep,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.semibold,
  },
  removeButton: {
    alignItems: 'center',
    backgroundColor: colors.dangerTint,
    borderRadius: radii.md,
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    minHeight: sizes.touchTarget,
  },
  removeLabel: {
    color: colors.danger,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.semibold,
  },
  pressed: { opacity: 0.85 },
}));
