import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { formatPaisa } from '@/domain/money';
import { formatQuantity } from '@/domain/quantity';
import type { ProductRecord } from '@/domain/records';
import { useSearchList } from '@/shared/hooks/useSearchList';
import { EmptyState, ErrorState, IconButton, ListRow, LoadingList, SearchBar } from '@/shared/ui';
import { fontWeights, makeStyles } from '@/shared/theme';

import { useBillStyles } from './billStyles';

const MAX_ROWS = 30;   // the picker is inside the bill's ScrollView: show 30, the search box finds the rest

/** Search products and tap + to add one to the bill. */
export default function ProductPicker({ onAdd }: { onAdd: (product: ProductRecord) => void }) {
  const shared = useBillStyles();
  const styles = useStyles();
  const { products } = useServices();
  const [search, setSearch] = useState('');
  const list = useSearchList('products', search, products.list, MAX_ROWS);

  return (
    <>
      <Text style={shared.sectionTitle} accessibilityRole="header">
        Products
      </Text>
      <SearchBar placeholder="Product search karein..." value={search} onChangeText={setSearch} />

      {list.loading && list.rows.length === 0 ? (
        <LoadingList rows={3} />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : list.rows.length === 0 ? (
        <EmptyState
          icon="cube-outline"
          title={search ? 'Ye product nahi mila' : 'Koi product nahi'}
          actionLabel="Product add karein"
          onAction={() => router.push('/add-product')}
        />
      ) : (
        <View style={shared.list}>
          {list.rows.map((product) => {
            const stock = formatQuantity(product.stockMilli, product.unit);
            return (
              <ListRow
                key={product.id}
                title={product.name}
                accessibilityLabel={`${product.name}, ${formatPaisa(product.pricePaisa)} fi ${product.unit}, stock ${stock}`}
                subtitle={
                  <Text style={shared.meta}>
                    {formatPaisa(product.pricePaisa)} / {product.unit} · Stock:{' '}
                    <Text style={[styles.stock, product.stockMilli < 0 && styles.negative, product.stockMilli === 0 && styles.zero]}>
                      {stock}
                    </Text>
                  </Text>
                }
                trailing={
                  <IconButton icon="add" variant="filled" label={`${product.name} bill me add karein`} onPress={() => onAdd(product)} />
                }
              />
            );
          })}
        </View>
      )}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  stock: { fontWeight: fontWeights.medium },
  negative: { color: colors.danger, fontWeight: fontWeights.bold },
  zero: { color: colors.orangeText },
}));
