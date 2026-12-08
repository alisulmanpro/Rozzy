/**
 * Products list. Task 7/8: loads through useSearchList (reloads when products change),
 * each row is ./components/ProductCard.
 */
import { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import type { ProductRecord } from '@/domain/records';
import { useSearchList } from '@/shared/hooks/useSearchList';
import { Button, EmptyState, ErrorState, LoadingList, Screen, SearchBar } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

import ProductCard from './components/ProductCard';

export default function ProductsScreen() {
  const styles = useStyles();
  const { products, shops } = useServices();
  const [query, setQuery] = useState('');

  // a new shop starts with the catalogue of common items
  const load = useCallback(
    async (search: string) => {
      const rows = await products.list(search);
      if (rows.length > 0 || search) return rows;
      const shop = await shops.getActive();
      return shop && (await products.ensureCatalogueSeeded(shop.id)) > 0 ? products.list(search) : rows;
    },
    [products, shops],
  );
  const list = useSearchList('products', query, load);

  const remove = (product: ProductRecord) => {
    Alert.alert(
      'Product remove karein?',
      `${product.name} ko product list se remove kar diya jayega. Purane bills ka record safe rahega.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            void products.remove(product.id).catch((err: unknown) =>
              Alert.alert('Error', err instanceof Error ? err.message : 'Product remove nahi ho saka.'),
            ),
        },
      ],
    );
  };

  const empty = list.loading ? (
    <LoadingList />
  ) : list.error ? (
    <ErrorState message="Products load nahi ho sakein." onRetry={list.reload} />
  ) : (
    <EmptyState
      icon="cube-outline"
      title={query.trim() ? 'Koi matching cheez nahi mili' : 'Abhi koi product nahi'}
      actionLabel="Nayi cheez add karein"
      onAction={() => router.push('/add-product')}
    />
  );

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Products
        </Text>
        <Text style={styles.count}>{`${list.rows.length} cheezein`}</Text>
      </View>

      <FlatList
        data={list.error ? [] : list.rows}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={<SearchBar placeholder="Cheez dhoondein" value={query} onChangeText={setQuery} />}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            onEdit={() => router.push({ pathname: '/add-product', params: { id: item.id } })}
            onRemove={() => remove(item)}
          />
        )}
        showsVerticalScrollIndicator={false}
      />

      <View style={styles.fab}>
        <Button label="+ Nayi cheez" onPress={() => router.push('/add-product')} accessibilityLabel="Nayi cheez add karein" />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  count: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  list: { gap: spacing.md, padding: spacing.xl, paddingBottom: 110 },
  fab: { position: 'absolute', right: spacing.xl, bottom: spacing.xl },
}));
