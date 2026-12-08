import { Pressable, Text } from 'react-native';

import { fontSizes, fonts, makeStyles, sizes, spacing } from '@/shared/theme';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Shows a × and reads "hataein" to TalkBack. */
  removable?: boolean;
  disabled?: boolean;
};

/** A small choice or tag (unit, alias). Tap area is 48 dp high even though it looks small. */
export default function Chip({ label, selected = false, onPress, removable = false, disabled = false }: ChipProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={removable ? `${label} hataein` : label}
      accessibilityState={{ selected, disabled }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [styles.chip, selected && styles.selected, removable && styles.tag, pressed && styles.pressed]}
    >
      <Text style={[styles.label, selected && styles.labelSelected, removable && styles.labelTag]}>
        {label}
        {removable ? '  ×' : ''}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: {
    minHeight: sizes.touchTarget - 8,
    minWidth: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  selected: { backgroundColor: colors.violet, borderColor: colors.violet },
  tag: { backgroundColor: colors.violetTint, borderColor: colors.violetTint },
  pressed: { opacity: 0.8 },
  label: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body },
  labelSelected: { color: colors.textOnAccent },
  labelTag: { color: colors.violetDeep },
}));
