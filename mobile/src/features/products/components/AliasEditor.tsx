import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button, Chip } from '@/shared/ui';
import { fontSizes, fonts, makeStyles, radii, sizes, spacing, useTheme } from '@/shared/theme';

type Props = { aliases: string[]; disabled: boolean; onAdd: (text: string) => void; onRemove: (alias: string) => void };

/** The words Rozzy should recognise for this product. */
export default function AliasEditor({ aliases, disabled, onAdd, onRemove }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const add = () => {
    onAdd(text);
    setText('');
  };

  return (
    <>
      <View style={styles.chips}>
        {aliases.map((alias) => (
          <Chip key={alias} label={alias} removable disabled={disabled} onPress={() => onRemove(alias)} />
        ))}
      </View>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={text}
          editable={!disabled}
          onChangeText={setText}
          placeholder="Misal: aata, atta"
          placeholderTextColor={colors.textCaption}
          onSubmitEditing={add}
          returnKeyType="done"
          accessibilityLabel="Naya bolne ka lafz"
        />
        <Button label="Add" variant="secondary" onPress={add} disabled={disabled} accessibilityLabel="Lafz add karein" />
      </View>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: sizes.touchTarget,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
}));
