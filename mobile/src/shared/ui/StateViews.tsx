/**
 * The states every screen shows (Task 10): loading, empty, error.
 * Same look everywhere, and TalkBack hears each one.
 */
import { Ionicons } from '@react-native-vector-icons/ionicons';
import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import type { DimensionValue } from 'react-native';

import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';

import Button from './Button';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function EmptyState({
  icon = 'file-tray-outline',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.box} accessible={!onAction} accessibilityLabel={[title, message].filter(Boolean).join('. ')}>
      <Ionicons name={icon} size={36} color={colors.violetMuted} />
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" /> : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = 'Kuch ghalat ho gaya',
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.box, styles.errorBox]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle-outline" size={36} color={colors.danger} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? <Button label="Dobara try karein" onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

/** A grey block that gently pulses while data loads. */
export function Skeleton({ height = 64, width = '100%' }: { height?: number; width?: DimensionValue }) {
  const styles = useStyles();
  const [opacity] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 600, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return <Animated.View style={[styles.skeleton, { height, width, opacity }]} />;
}

/** Some skeleton rows, read by TalkBack as "Load ho raha hai". */
export function LoadingList({ rows = 4 }: { rows?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.list} accessible accessibilityLabel="Load ho raha hai" accessibilityState={{ busy: true }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderCard,
  },
  errorBox: { borderColor: colors.dangerBorder, backgroundColor: colors.dangerTint },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold, textAlign: 'center' },
  message: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body, textAlign: 'center' },
  skeleton: { backgroundColor: colors.disabledBg, borderRadius: radii.md },
  list: { gap: spacing.sm },
}));
