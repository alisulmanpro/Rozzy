import { Text, TextInput, View } from 'react-native';
import type { StyleProp, TextInputProps, ViewStyle } from 'react-native';

import { fontSizes, fonts, makeStyles, radii, sizes, spacing, useTheme } from '@/shared/theme';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string | null;
  hint?: string;
  style?: StyleProp<ViewStyle>;
};

/** Label + input + error text. The label is also what TalkBack reads. */
export default function TextField({ label, error, hint, style, ...input }: TextFieldProps) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <View style={[styles.wrap, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textCaption}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        {...input}
        style={[styles.input, error ? styles.inputError : null]}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: 6 },
  label: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
  input: {
    minHeight: sizes.touchTarget,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  inputError: { borderColor: colors.danger },
  error: { color: colors.dangerText, fontFamily: fonts.body, fontSize: fontSizes.caption },
  hint: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
}));
