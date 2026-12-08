/** Customers list with total udhaar. Task 7/8: useSearchList + CustomerRow. */
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { formatPaisa, sumPaisa } from '@/domain/money';
import { useSearchList } from '@/shared/hooks/useSearchList';
import { Button, EmptyState, ErrorState, LoadingList, Screen, SearchBar } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

import CustomerRow from './components/CustomerRow';

export default function CustomersScreen() {
  const styles = useStyles();
  const { customers } = useServices();
  const [search, setSearch] = useState('');
  const list = useSearchList('customers', search, customers.list);
  const udhaar = sumPaisa(list.rows.map((c) => Math.max(0, c.outstandingPaisa)));

  const empty = list.loading ? (
    <LoadingList />
  ) : list.error ? (
    <ErrorState message={list.error} onRetry={list.reload} />
  ) : (
    <EmptyState
      icon="people-outline"
      title={search ? 'Customer nahi mila' : 'Abhi koi customer nahi'}
      message={search ? 'Doosra naam ya phone number search karein.' : undefined}
      actionLabel={search ? undefined : 'Customer add karein'}
      onAction={() => router.push('/add-customer')}
    />
  );

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            Customers
          </Text>
          <Text style={styles.subtitle}>{`Udhaar baqi · ${formatPaisa(udhaar)}`}</Text>
        </View>
        <Button label="+ Add" onPress={() => router.push('/add-customer')} accessibilityLabel="Naya customer add karein" />
      </View>

      <FlatList
        data={list.error ? [] : list.rows}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={<SearchBar placeholder="Naam ya phone number search karein" value={search} onChangeText={setSearch} />}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <CustomerRow customer={item} onPress={() => router.push({ pathname: '/customers/[id]', params: { id: item.id } })} />
        )}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  subtitle: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.small },
  list: { gap: spacing.md, padding: spacing.xl },
}));
