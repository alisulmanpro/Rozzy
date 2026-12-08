import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';

import Screen from '@/shared/components/Screen';
import SegmentedControl from '@/shared/components/SegmentedControl';
import {
  listProducts,
  type ProductRecord,
} from '@/core/database/repositories/productRepository';
import {
  createBill,
  type BillPaymentMethod,
} from '@/core/database/repositories/billRepository';
import {
  listCustomers,
  type CustomerRecord,
} from '@/core/database/repositories/customerRepository';
import {
  clearCartDraft,
  loadCartDraft,
  saveCartDraft,
} from '@/core/database/repositories/cartDraftRepository';
import { formatPaisa } from '@/domain/money';
import { formatQuantity } from '@/domain/quantity';
import { consumePendingCartItems } from '@/shared/utils/pendingCartBridge';
import {
  addPendingToCart,
  addProductToCart,
  cartCreateBillItem,
  cartLineInput,
  parseMoneyText,
  previewCart,
  releaseFixedTotal,
  type CartItem,
} from './cart';
import { cartKeyNumber, type BillDraft } from './billDraft';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  spacing,
} from '@/shared/theme';

export default function BillScreen() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartKeyRef = useRef(0);
  const nextCartKey = () => `line-${(cartKeyRef.current += 1)}`;
  const [search, setSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [discount, setDiscount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<BillPaymentMethod>('cash');
  const [paymentType, setPaymentType] = useState('Cash');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // B14: one id per bill, made when the screen opens. Saving twice with it gives back the same bill.
  const clientBillIdRef = useRef(randomUUID());
  // The lock is a ref, so a second tap in the same frame sees it at once (state would be one render late).
  const savingRef = useRef(false);
  const savedRef = useRef(false);
  const draftLoadedRef = useRef(false);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cart draft: bring back what was on the screen before the app was killed.
  useEffect(() => {
    let active = true;

    loadCartDraft<BillDraft>()
      .then((draft) => {
        if (!active || !draft || draft.cart.length === 0) return;

        clientBillIdRef.current = draft.clientBillId;
        cartKeyRef.current = Math.max(cartKeyRef.current, ...draft.cart.map((i) => cartKeyNumber(i.key)));
        setCart((current) => [...draft.cart, ...current]);
        setSelectedCustomer(draft.customer);
        setDiscount(draft.discount);
        setPaidAmount(draft.paidAmount);
        setPaymentType(draft.paymentType);
        setPaymentMethod(draft.paymentMethod);
      })
      .catch((err: unknown) => console.warn('Cart draft load failed:', err))
      .finally(() => {
        draftLoadedRef.current = true;
      });

    return () => {
      active = false;
    };
  }, []);

  // ...and keep it saved while the shopkeeper works.
  useEffect(() => {
    if (!draftLoadedRef.current || savedRef.current) return;

    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);

    draftTimerRef.current = setTimeout(() => {
      if (savedRef.current) return;

      const write =
        cart.length === 0
          ? clearCartDraft()
          : saveCartDraft<BillDraft>({
              clientBillId: clientBillIdRef.current,
              cart,
              customer: selectedCustomer,
              discount,
              paidAmount,
              paymentType,
              paymentMethod,
            });

      write.catch((err: unknown) => console.warn('Cart draft save failed:', err));
    }, 400);

    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [cart, selectedCustomer, discount, paidAmount, paymentType, paymentMethod]);

  const loadData = useCallback(async () => {
    try {
      const [productRows, customerRows] = await Promise.all([
        listProducts(search),
        listCustomers(customerSearch),
      ]);
      setError('');
      setProducts(productRows);
      setCustomers(customerRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Data load nahi ho saka.');
    } finally {
      setLoading(false);
    }
  }, [search, customerSearch]);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void loadData();

      const importPendingVoiceItems = async () => {
        const pendingItems = await consumePendingCartItems();
        if (!active || pendingItems.length === 0) return;

        setCart((current) => addPendingToCart(current, pendingItems, nextCartKey));
      };

      void importPendingVoiceItems();

      return () => {
        active = false;
      };
    }, [loadData]),
  );

  const discountPaisa = parseMoneyText(discount) ?? 0;
  const paidInput = paidAmount.trim() === '' ? null : (parseMoneyText(paidAmount) ?? 0);

  // The same function createBill uses, so what you see is what gets saved.
  const preview = useMemo(
    () => previewCart(cart, discountPaisa, null),
    [cart, discountPaisa],
  );
  const subtotalPaisa = preview.totals.subtotalPaisa;
  const totalPaisa = Math.max(0, preview.totals.totalPaisa);
  const paidPaisa = paidInput ?? (paymentType === 'Cash' ? totalPaisa : 0);
  const outstandingPaisa = Math.max(0, totalPaisa - paidPaisa);

  const addProduct = (product: ProductRecord) => {
    setCart((current) => addProductToCart(current, product, nextCartKey));
  };

  const updateCartItem = (
    key: string,
    field: 'quantity' | 'price',
    value: string,
  ) => {
    if (value !== '' && !/^\d*\.?\d*$/.test(value)) return;
    setCart((current) =>
      current.map((item) =>
        item.key === key ? { ...releaseFixedTotal(item), [field]: value } : item,
      ),
    );
  };

  const removeCartItem = (key: string) => {
    setCart((current) => current.filter((item) => item.key !== key));
  };

  const executeSaveBill = async () => {
    if (savingRef.current) return;
    savingRef.current = true;

    try {
      setSaving(true);
      const bill = await createBill({
        items: cart.map(cartCreateBillItem),
        customerId: selectedCustomer?.id ?? null,
        discountPaisa,
        paidPaisa,
        paymentMethod: paidPaisa > 0 ? paymentMethod : null,
        clientBillId: clientBillIdRef.current,
      });

      // the draft was deleted with the bill; make sure no late autosave writes it back
      savedRef.current = true;
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);

      router.replace({
        pathname: '/bill-done',
        params: { billId: bill.id },
      });
    } catch (err) {
      Alert.alert(
        'Bill save nahi hua',
        err instanceof Error ? err.message : 'Koi masla aa gaya. Dobara try karein.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveBill = async () => {
    if (savingRef.current) return;
    if (cart.length === 0) {
      Alert.alert('Bill khaali hai', 'Pehle kam az kam ek product add karein.');
      return;
    }

    const insufficientItems: { name: string; requested: string; available: string; unit: string }[] = [];

    for (const item of cart) {
      const line = cartLineInput(item);

      if (!line) {
        Alert.alert(
          'Quantity ya rate ghalat hai',
          `${item.product.name} ki quantity aur rate sahi enter karein.`,
        );
        return;
      }

      const lineIsFree =
        line.pricing.kind === 'total'
          ? line.pricing.totalPaisa <= 0
          : line.pricing.pricePaisa <= 0;

      if (lineIsFree) {
        Alert.alert(
          'Rate ghalat hai',
          `${item.product.name} ka rate Rs 0 se zyada enter karein.`,
        );
        return;
      }

      if (line.quantityMilli > item.product.stockMilli) {
        insufficientItems.push({
          name: item.product.name,
          requested: formatQuantity(line.quantityMilli, item.unit),
          available: formatQuantity(item.product.stockMilli, item.unit),
          unit: item.unit,
        });
      }
    }

    if (preview.totals.issues.includes('discount_exceeds_subtotal')) {
      Alert.alert('Discount ghalat hai', 'Discount subtotal se zyada nahi ho sakta.');
      return;
    }
    if (paidPaisa > totalPaisa) {
      Alert.alert('Payment ghalat hai', 'Received amount total se zyada nahi ho sakta.');
      return;
    }
    if (outstandingPaisa > 0 && !selectedCustomer) {
      Alert.alert('Customer select karein', 'Udhaar ya partial payment ke liye customer zaroori hai.');
      return;
    }
    if (paidPaisa > 0 && !paymentMethod) {
      Alert.alert('Payment method', 'Payment method select karein.');
      return;
    }

    if (insufficientItems.length > 0) {
      const details = insufficientItems
        .map(
          (i) =>
            `• ${i.name}: Chahiye ${i.requested} ${i.unit} (Available: ${i.available} ${i.unit})`,
        )
        .join('\n');

      Alert.alert(
        'Kam Stock Ki Wazahat / Stock Kam Hai',
        `Mandarja zail products ka stock kam/khatam hai:\n\n${details}\n\nKya aap negative stock ke sath bill save karna chahte hain?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Haan, Save Karein',
            onPress: () => {
              void executeSaveBill();
            },
          },
        ],
      );
      return;
    }

    await executeSaveBill();
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <Pressable onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="chevron-back" size={24} color={colors.ink} />
            </Pressable>
            <View style={styles.headerTitleGroup}>
              <Text style={styles.headerTitle}>Naya Bill</Text>
              <Text style={styles.headerCaption}>Manual billing</Text>
            </View>
            <Pressable
              onPress={() => router.push('/voice')}
              style={styles.voiceButton}
              accessibilityRole="button"
              accessibilityLabel="Voice billing"
            >
              <Ionicons name="mic" size={20} color={colors.white} />
            </Pressable>
          </View>

          <Text style={styles.sectionTitle}>Products</Text>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={19} color={colors.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Product search karein..."
              placeholderTextColor={colors.textCaption}
              style={styles.searchInput}
            />
          </View>

          {loading ? (
            <ActivityIndicator color={colors.violet} style={styles.loader} />
          ) : error ? (
            <View style={styles.emptyBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => void loadData()}>
                <Text style={styles.linkText}>Dobara try karein</Text>
              </Pressable>
            </View>
          ) : products.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.mutedText}>Koi active product nahi mila.</Text>
              <Pressable onPress={() => router.push('/add-product')}>
                <Text style={styles.linkText}>Product add karein</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.productList}>
              {products.map((product) => (
                <View key={product.id} style={styles.productRow}>
                  <View style={styles.productInfo}>
                    <Text style={styles.productName}>{product.name}</Text>
                    <Text style={styles.productMeta}>
                      {formatPaisa(product.pricePaisa)} / {product.unit} · Stock:{' '}
                      <Text
                        style={[
                          styles.stockHighlight,
                          product.stockMilli < 0 && styles.negativeStock,
                          product.stockMilli === 0 && styles.zeroStock,
                        ]}
                      >
                        {formatQuantity(product.stockMilli, product.unit)}
                      </Text>
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => addProduct(product)}
                    style={styles.addButton}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add" size={22} color={colors.white} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Bill items ({cart.length})</Text>

          {cart.length === 0 ? (
            <Text style={styles.mutedText}>Products list se items add karein.</Text>
          ) : (
            <View style={styles.cartList}>
              {cart.map((item, index) => {
                const lineInput = cartLineInput(item);
                const lineTotal = preview.lineTotals[index];
                const outOfStock =
                  lineInput !== null && lineInput.quantityMilli > item.product.stockMilli;

                return (
                  <View key={item.key} style={styles.cartCard}>
                    <View style={styles.cartHeader}>
                      <Text style={styles.productName}>{item.product.name}</Text>
                      <Pressable onPress={() => removeCartItem(item.key)}>
                        <Ionicons name="trash-outline" size={19} color={colors.orangeText} />
                      </Pressable>
                    </View>
                    <View style={styles.cartInputs}>
                      <View style={styles.cartInputGroup}>
                        <Text style={styles.inputLabel}>Quantity ({item.unit})</Text>
                        <TextInput
                          value={item.quantity}
                          onChangeText={(value) => updateCartItem(item.key, 'quantity', value)}
                          keyboardType="decimal-pad"
                          style={styles.cartInput}
                        />
                      </View>
                      <View style={styles.cartInputGroup}>
                        <Text style={styles.inputLabel}>Rate (Rs / {item.priceUnit})</Text>
                        <TextInput
                          value={item.price}
                          onChangeText={(value) => updateCartItem(item.key, 'price', value)}
                          keyboardType="decimal-pad"
                          style={styles.cartInput}
                        />
                      </View>
                      <View style={styles.lineTotal}>
                        <Text style={styles.inputLabel}>Amount</Text>
                        <Text style={styles.lineAmount}>
                          {lineTotal === null ? '—' : formatPaisa(lineTotal)}
                        </Text>
                      </View>
                    </View>
                    {outOfStock && lineInput && (
                      <View style={styles.stockWarningBox}>
                        <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                        <Text style={styles.stockWarningText}>
                          Stock se zyada quantity hai ·{' '}
                          {item.product.stockMilli <= 0
                            ? `Abhi stock available nahi hai (${formatQuantity(item.product.stockMilli, item.product.unit)} ${item.product.unit})`
                            : `Available: ${formatQuantity(item.product.stockMilli, item.product.unit)} ${item.product.unit}`}{' '}
                          (Maangi gayi: {item.quantity || 0} {item.unit})
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Customer (optional)</Text>
          <View style={styles.searchBox}>
            <Ionicons name="person-outline" size={19} color={colors.textSecondary} />
            <TextInput
              value={customerSearch}
              onChangeText={setCustomerSearch}
              placeholder="Customer search karein..."
              placeholderTextColor={colors.textCaption}
              style={styles.searchInput}
            />
          </View>
          {selectedCustomer ? (
            <View style={styles.selectedCustomer}>
              <Text style={styles.productName}>{selectedCustomer.name}</Text>
              <Pressable onPress={() => setSelectedCustomer(null)}>
                <Text style={styles.linkText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.customerList}>
              {customers.slice(0, 5).map((customer) => (
                <Pressable
                  key={customer.id}
                  onPress={() => setSelectedCustomer(customer)}
                  style={styles.customerOption}
                >
                  <Text style={styles.productName}>{customer.name}</Text>
                  <Text style={styles.productMeta}>{customer.phone || 'Phone nahi diya'}</Text>
                </Pressable>
              ))}
              {customers.length === 0 ? (
                <Text style={styles.mutedText}>Customer list khaali hai.</Text>
              ) : null}
            </View>
          )}

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Payment</Text>
          <Text style={styles.inputLabel}>Payment type</Text>
          <SegmentedControl
            options={['Cash', 'Partial', 'Udhaar']}
            value={paymentType}
            onChange={(value) => {
              setPaymentType(value);
              if (value === 'Cash') {
                setPaidAmount('');
                setPaymentMethod('cash');
              } else if (value === 'Udhaar') {
                setPaidAmount('0');
              } else {
                setPaidAmount('');
              }
            }}
          />
          {paymentType !== 'Cash' ? (
            <>
              <Text style={styles.inputLabel}>Received amount (Rs)</Text>
              <TextInput
                value={paidAmount}
                onChangeText={setPaidAmount}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.amountInput}
              />
            </>
          ) : null}
          {paidPaisa > 0 ? (
            <>
              <Text style={styles.inputLabel}>Payment method</Text>
              <SegmentedControl
                options={['Cash', 'Bank', 'Other']}
                value={paymentMethod === 'cash' ? 'Cash' : paymentMethod === 'bank' ? 'Bank' : 'Other'}
                onChange={(value) =>
                  setPaymentMethod(value === 'Cash' ? 'cash' : value === 'Bank' ? 'bank' : 'other')
                }
              />
            </>
          ) : null}

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Bill summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text style={styles.summaryValue}>{formatPaisa(subtotalPaisa)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Discount (Rs)</Text>
            <TextInput
              value={discount}
              onChangeText={setDiscount}
              keyboardType="decimal-pad"
              style={styles.discountInput}
            />
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalAmount}>{formatPaisa(totalPaisa)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Received</Text>
            <Text style={styles.summaryValue}>{formatPaisa(paidPaisa)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Remaining</Text>
            <Text style={[styles.summaryValue, outstandingPaisa > 0 && styles.outstanding]}>
              {formatPaisa(outstandingPaisa)}
            </Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            disabled={saving || cart.length === 0}
            onPress={() => void saveBill()}
            style={({ pressed }) => [
              styles.saveButton,
              (saving || cart.length === 0) && styles.saveButtonDisabled,
              pressed && styles.pressed,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.saveButtonText}>Bill save karein · {formatPaisa(totalPaisa)}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: { width: 40, height: 44, justifyContent: 'center' },
  headerTitleGroup: { flex: 1 },
  headerTitle: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.heading, fontWeight: fontWeights.bold },
  headerCaption: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  voiceButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold, marginTop: spacing.sm },
  searchBox: { height: 48, borderWidth: 1, borderColor: colors.borderInput, borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: spacing.md },
  searchInput: { flex: 1, color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body },
  loader: { padding: spacing.xl },
  emptyBox: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.white, borderRadius: radii.md },
  errorText: { color: colors.orangeText, fontFamily: fonts.body, fontSize: fontSizes.body },
  linkText: { color: colors.violetLink, fontFamily: fonts.heading, fontWeight: fontWeights.semibold },
  mutedText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.small, paddingVertical: spacing.sm },
  productList: { gap: spacing.sm },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.borderCard, borderRadius: radii.md, padding: spacing.md },
  productInfo: { flex: 1, gap: 4 },
  productName: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  productMeta: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  addButton: { width: 38, height: 38, borderRadius: radii.md, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  addButtonDisabled: { backgroundColor: colors.textCaption, opacity: 0.55 },
  divider: { height: 1, backgroundColor: colors.borderCard, marginVertical: spacing.sm },
  cartList: { gap: spacing.sm },
  cartCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.borderCard, borderRadius: radii.md, padding: spacing.md, gap: spacing.md },
  cartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cartInputs: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  cartInputGroup: { flex: 1, gap: 5 },
  inputLabel: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption, marginBottom: 5 },
  cartInput: { height: 42, borderWidth: 1, borderColor: colors.borderInput, borderRadius: radii.sm, paddingHorizontal: 8, color: colors.ink, fontFamily: fonts.body },
  lineTotal: { flex: 1, gap: 5 },
  lineAmount: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.body, fontWeight: fontWeights.semibold, paddingVertical: 10 },
  customerList: { gap: spacing.xs },
  customerOption: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.borderCard, borderRadius: radii.sm, padding: spacing.md, gap: 3 },
  selectedCustomer: { backgroundColor: colors.violetTint, borderRadius: radii.md, padding: spacing.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amountInput: { height: 46, borderWidth: 1, borderColor: colors.borderInput, borderRadius: radii.md, paddingHorizontal: spacing.md, color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
  summaryLabel: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.body },
  summaryValue: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body, fontWeight: fontWeights.medium },
  discountInput: { width: 110, height: 38, borderWidth: 1, borderColor: colors.borderInput, borderRadius: radii.sm, paddingHorizontal: spacing.sm, textAlign: 'right', color: colors.ink },
  totalLabel: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.bold },
  totalAmount: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  stockHighlight: { fontFamily: fonts.body, fontWeight: fontWeights.medium },
  negativeStock: { color: '#DC2626', fontWeight: fontWeights.bold },
  zeroStock: { color: colors.orangeText },
  stockWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginTop: 2,
  },
  stockWarningText: {
    flex: 1,
    color: '#DC2626',
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: fontWeights.medium,
  },
  outstanding: { color: colors.orangeText },
  footer: { backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.borderCard, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  saveButton: { height: 54, backgroundColor: colors.violet, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  saveButtonDisabled: { opacity: 0.45 },
  saveButtonText: { color: colors.white, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.82 },
});
