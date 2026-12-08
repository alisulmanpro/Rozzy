import type { StyleProp, ViewStyle } from 'react-native';

import Button from './Button';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  height?: number;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Kept for older screens: the primary `Button` (Task 9). */
export default function PrimaryButton({ label, onPress, height, loading, disabled, style }: PrimaryButtonProps) {
  return <Button label={label} onPress={onPress} loading={loading} disabled={disabled} style={[height ? { minHeight: height } : null, style]} />;
}
