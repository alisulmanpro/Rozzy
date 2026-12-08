/**
 * Add or edit a product. Task 7: the form rules are in domain/productForm (tested),
 * aliases in ./components/AliasEditor, and the parts come from shared/ui.
 */
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { UNITS } from '@/domain/catalogue/products';
import { addAlias, emptyProductForm, formToProductInput, productToForm, type ProductForm } from '@/domain/productForm';
import { Button, Chip, ErrorState, IconButton, Screen, TextField } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

import AliasEditor from './components/AliasEditor';

export default function AddProductScreen() {
  const styles = useStyles();
  const { products } = useServices();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const productId = typeof id === 'string' ? id : undefined;
  const editing = Boolean(productId);

  const [form, setForm] = useState<ProductForm>(emptyProductForm);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const busy = loading || saving;

  const set = (patch: Partial<ProductForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError('');
  };

  useEffect(() => {
    if (!productId) return;
    let active = true;
    products
      .getById(productId)
      .then((p) => {
        if (!active) return;
        if (p) setForm(productToForm(p));
        else setLoadError('Product nahi mila. Shayad remove ho chuka hai.');
      })
      .catch((err: unknown) => active && setLoadError(err instanceof Error ? err.message : 'Product details load nahi ho sakein.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [productId, products]);

  const save = async () => {
    if (savingRef.current || loading) return;
    const result = formToProductInput(form);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (productId) await products.update(productId, result.input);
      else await products.create(result.input);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Product save nahi ho saka. Dobara try karein.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.topBar}>
          <IconButton icon="chevron-back" size={24} label="Wapas" onPress={() => router.back()} />
          <Text style={styles.title} accessibilityRole="header">
            {editing ? 'Product edit karein' : 'Nayi cheez'}
          </Text>
        </View>

        {loadError ? (
          <View style={styles.form}>
            <ErrorState message={loadError} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {loading ? <Text style={styles.helper}>Product details load ho rahi hain...</Text> : null}

            <TextField
              label="Cheez ka naam"
              value={form.name}
              editable={!busy}
              onChangeText={(name) => set({ name })}
              placeholder="Misal: Aata"
              autoCapitalize="sentences"
            />

            <View style={styles.field}>
              <Text style={styles.label}>Kis cheez se bechte hain?</Text>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {UNITS.map((u) => (
                  <Chip key={u} label={u} selected={u === form.unit} disabled={busy} onPress={() => set({ unit: u })} />
                ))}
              </View>
            </View>

            <TextField
              label={`Rate, Rs (1 ${form.unit} ka)`}
              value={form.price}
              editable={!busy}
              onChangeText={(price) => set({ price })}
              placeholder="0"
              keyboardType="decimal-pad"
              hint="Agar rate nahi bataya to Rozzy bill mein aap se poochay ga."
            />

            <View style={styles.field}>
              <Text style={styles.label}>Bolne ke alfaz (Rozzy inhein pehchane ga)</Text>
              <AliasEditor
                aliases={form.aliases}
                disabled={busy}
                onAdd={(text) => set({ aliases: addAlias(form, text) })}
                onRemove={(alias) => set({ aliases: form.aliases.filter((a) => a !== alias) })}
              />
            </View>

            <TextField
              label={`Stock abhi kitna hai, ${form.unit} (optional)`}
              value={form.stock}
              editable={!busy}
              onChangeText={(stock) => set({ stock })}
              placeholder="0"
              keyboardType="decimal-pad"
              error={error || null}
            />
          </ScrollView>
        )}

        <View style={styles.buttons}>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} style={styles.flex} />
          <Button
            label={editing ? 'Changes save karein' : 'Save karein'}
            onPress={() => void save()}
            loading={saving}
            disabled={loading || Boolean(loadError)}
            style={styles.flex}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  topBar: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.md },
  title: { color: colors.ink, flex: 1, fontFamily: fonts.heading, fontSize: fontSizes.heading, fontWeight: fontWeights.bold },
  form: { gap: 18, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  field: { gap: spacing.sm },
  label: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.small, fontWeight: fontWeights.medium },
  helper: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
}));
