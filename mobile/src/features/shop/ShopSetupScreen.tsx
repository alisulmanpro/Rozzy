import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import PrimaryButton from '@/shared/ui/PrimaryButton';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing } from '@/shared/theme';

import FormInput from './components/FormInput';
import { useSessionActions } from '@/state/useSessionActions';

const DEFAULT_LANGUAGE = 'Roman Urdu';

type ShopFormErrors = {
  shopName?: string;
};

export default function ShopSetupScreen() {
  const session = useSessionActions();
  const styles = useStyles();
  const [shopName, setShopName] = useState('');
  const [city, setCity] = useState('');
  const language = DEFAULT_LANGUAGE;
  const billFooter = '';
  const [errors, setErrors] = useState<ShopFormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleShuruKarein = async () => {
    if (isSaving) return;

    const nextErrors: ShopFormErrors = {};

    if (!shopName.trim()) {
      nextErrors.shopName = 'Shop name is required.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      await session.createShop({
        name: shopName,
        city,
        language,
        billFooter,
      });

    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to save your shop. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.eyebrow}>ONE-TIME SETUP</Text>

            <Text style={styles.heading}>Set up your shop</Text>
          </View>

          <FormInput
            label="Shop name *"
            placeholder="Enter your shop name"
            value={shopName}
            onChangeText={(text) => {
              setShopName(text);
              if (errors.shopName) {
                setErrors({ ...errors, shopName: undefined });
              }
              setSaveError(null);
            }}
            autoCapitalize="words"
            autoCorrect={false}
            error={errors.shopName}
          />

          <FormInput
            label="City (optional)"
            placeholder="Enter your city"
            value={city}
            onChangeText={setCity}
            autoCapitalize="words"
            autoCorrect={false}
          />

          <View style={styles.zubaanBlock}>
            <Text style={styles.zubaanLabel}>Voice Assistant</Text>
            <Text style={styles.zubaanHelper}>
              Urdu · Female voice
            </Text>
          </View>

          {saveError ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{saveError}</Text>
            </View>
          ) : null}

          <PrimaryButton
            label="Get Started"
            loading={isSaving}
            onPress={handleShuruKarein}
            style={styles.cta}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, gap: 22, paddingHorizontal: spacing.xxl, paddingTop: spacing.xl, paddingBottom: 28 },
  header: { gap: 10 },
  eyebrow: {
    color: colors.violet,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },

  heading: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: fontSizes.display,
    fontWeight: fontWeights.bold,
    lineHeight: 35,
  },
  zubaanBlock: { gap: 10 },
  zubaanLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: fontWeights.medium,
  },
  zubaanHelper: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  notice: {
    backgroundColor: colors.orangeTint,
    borderColor: colors.orange,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
  },

  noticeText: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    lineHeight: 19,
    textAlign: 'center',
  },
  cta: { marginTop: 'auto' },
}));
