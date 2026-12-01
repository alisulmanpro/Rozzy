import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import FormInput from '@/features/shop/components/FormInput';
import PrimaryButton from '@/shared/components/PrimaryButton';
import { UNITS, type ProductUnit } from '@/shared/data/products';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  sizes,
  spacing,
} from '@/shared/theme';
import type { CustomItemDraft } from '@/shared/utils/customItem';

type CustomItemSheetProps = {
  visible: boolean;
  /** What the voice sentence gave us (name, unit, rate). */
  initial: CustomItemDraft | null;
  /** The words that were said, shown as the reason this form opened. */
  spokenName: string | null;
  error: string | null;
  busy: boolean;
  onSubmit: (draft: CustomItemDraft) => void;
  onCancel: () => void;
};

/** "Custom item banao": name + rate + unit, shown when the shopkeeper said something not in the shop. */
export default function CustomItemSheet({
  visible,
  initial,
  spokenName,
  error,
  busy,
  onSubmit,
  onCancel,
}: CustomItemSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.scrim}>
        {visible && initial ? (
          <CustomItemForm
            initial={initial}
            spokenName={spokenName}
            error={error}
            busy={busy}
            onSubmit={onSubmit}
            onCancel={onCancel}
          />
        ) : null}
      </View>
    </Modal>
  );
}

type CustomItemFormProps = Omit<CustomItemSheetProps, 'visible' | 'initial'> & {
  initial: CustomItemDraft;
};

// The form mounts every time the sheet opens, so its fields start from the spoken draft.
function CustomItemForm({
  initial,
  spokenName,
  error,
  busy,
  onSubmit,
  onCancel,
}: CustomItemFormProps) {
  const [name, setName] = useState(initial.name);
  const [rateText, setRateText] = useState(initial.rateText);
  const [unit, setUnit] = useState<ProductUnit>(initial.unit);

  return (
    <View style={styles.sheet}>
      <Text style={styles.title}>Naya item banayein</Text>
      {spokenName ? (
        <Text style={styles.hint}>
          {`"${spokenName}" aap ke products mein nahi mila. Naam aur rate likh kar bana lein.`}
        </Text>
      ) : null}

      <FormInput
        label="Item ka naam"
        value={name}
        onChangeText={setName}
        autoCapitalize="sentences"
      />

      <FormInput
        label="Rate (Rs)"
        value={rateText}
        onChangeText={setRateText}
        keyboardType="decimal-pad"
        placeholder="120"
      />

      <Text style={styles.unitLabel}>Unit</Text>
      <View style={styles.unitRow}>
        {UNITS.map((option) => {
          const selected = option === unit;
          return (
            <Pressable
              key={option}
              onPress={() => setUnit(option)}
              accessibilityRole="button"
              accessibilityLabel={`Unit ${option}`}
              accessibilityState={{ selected }}
              style={[styles.unitChip, selected && styles.unitChipSelected]}
            >
              <Text style={[styles.unitText, selected && styles.unitTextSelected]}>
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <PrimaryButton
          label={busy ? 'Ban raha hai…' : 'Item banao'}
          onPress={() => {
            if (!busy) onSubmit({ name, unit, rateText });
          }}
        />
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Chhor dein"
          style={styles.cancel}
        >
          <Text style={styles.cancelText}>Chhor dein</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: colors.scrim,
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    gap: spacing.md,
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  title: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: fontWeights.semibold,
  },
  hint: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  unitLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.medium,
  },
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  unitChip: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.borderInput,
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.lg,
  },
  unitChipSelected: {
    backgroundColor: colors.violet,
    borderColor: colors.violet,
  },
  unitText: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  unitTextSelected: {
    color: colors.white,
    fontWeight: fontWeights.semibold,
  },
  error: {
    color: colors.coralDestructive,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  cancel: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: sizes.touchTarget,
  },
  cancelText: {
    color: colors.violetLink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.medium,
  },
});
