import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { fontSizes, fontWeights, fonts, makeStyles, radii, sizes, spacing } from '@/shared/theme';

type ListRowProps = {
  title: string;
  subtitle?: ReactNode;
  /** Shown on the right: an amount, a badge, a button. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** What TalkBack reads for the whole row. Defaults to the title. */
  accessibilityLabel?: string;
};

/** One row of a list (product, customer, bill). */
export default function ListRow({ title, subtitle, trailing, onPress, accessibilityLabel }: ListRowProps) {
  const styles = useStyles();
  const body = (
    <>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? <Text style={styles.subtitle}>{subtitle}</Text> : subtitle}
      </View>
      {trailing}
    </>
  );

  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: {
    minHeight: sizes.touchTarget + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCard,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  pressed: { opacity: 0.8 },
  text: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  subtitle: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
}));
