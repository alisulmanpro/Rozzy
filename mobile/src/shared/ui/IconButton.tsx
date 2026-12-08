import { Ionicons } from '@react-native-vector-icons/ionicons';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { makeStyles, sizes, useTheme, type ThemeColors } from '@/shared/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type IconButtonProps = {
  icon: IconName;
  /** Required: an icon has no text, so TalkBack reads this (Task 10). */
  label: string;
  onPress: () => void;
  color?: keyof ThemeColors;
  /** 'filled' = violet circle, 'plain' = just the icon. */
  variant?: 'plain' | 'filled';
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** An icon you can tap. The tap area is always at least 48 x 48 dp, even for a small icon. */
export default function IconButton({
  icon,
  label,
  onPress,
  color,
  variant = 'plain',
  size = 22,
  disabled = false,
  style,
}: IconButtonProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const tint = color ? colors[color] : variant === 'filled' ? colors.textOnAccent : colors.ink;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [styles.base, variant === 'filled' && styles.filled, disabled && styles.off, pressed && styles.pressed, style]}
    >
      <Ionicons name={icon} size={size} color={tint} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  base: {
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: sizes.touchTarget / 2,
  },
  filled: { backgroundColor: colors.violet },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
}));
