import { ActivityIndicator, Pressable, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { fontSizes, fontWeights, fonts, makeStyles, radii, sizes, useTheme } from '@/shared/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  /** Read by TalkBack instead of the label, e.g. "Bill save karein, 1,250 rupay". */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** The one button of the app (Task 9). At least 48 dp high, shows a spinner while loading. */
export default function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const off = disabled || loading;
  const spinner = variant === 'primary' || variant === 'danger' ? colors.textOnAccent : colors.violet;

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: loading }}
      style={({ pressed }) => [styles.base, styles[variant], off && styles.off, pressed && styles.pressed, style]}
    >
      {loading ? (
        <ActivityIndicator color={spinner} />
      ) : (
        <Text style={[styles.label, styles[`${variant}Label`]]} numberOfLines={2}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  base: {
    minHeight: sizes.buttonHeight,
    borderRadius: radii.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primary: {
    backgroundColor: colors.violet,
    ...shadows.buttonGlow,
    borderWidth: 1,
    borderColor: colors.magenta,
  },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderInput },
  danger: { backgroundColor: colors.coralDestructive },
  ghost: { backgroundColor: 'transparent', minHeight: sizes.touchTarget },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.82 },
  label: { fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold, textAlign: 'center' },
  primaryLabel: { color: colors.textOnAccent },
  secondaryLabel: { color: colors.ink },
  dangerLabel: { color: colors.textOnAccent },
  ghostLabel: { color: colors.violetLink },
}));
