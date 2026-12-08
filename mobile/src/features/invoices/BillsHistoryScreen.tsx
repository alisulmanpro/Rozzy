/** All bills, newest first, searchable. Task 8: reloads when bills change (no reload on every focus). */
import { useCallback, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useServices } from '@/data/ServicesProvider';
import { useSearchList } from '@/shared/hooks/useSearchList';
import { BillCard, EmptyState, ErrorState, LoadingList, Screen, SearchBar } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing } from '@/shared/theme';

export default function BillsHistoryScreen() {
  const styles = useStyles();
  const { bills } = useServices();
  const [search, setSearch] = useState('');
  const load = useCallback((q: string) => bills.list(q, 500, 0), [bills]);
  const list = useSearchList('bills', search, load);

  const empty = list.loading ? (
    <LoadingList />
  ) : list.error ? (
    <ErrorState message={list.error} onRetry={list.reload} />
  ) : search.trim() ? (
    <EmptyState icon="search-outline" title="Koi bill nahi mila" message="Search badal kar dobara dekhein." />
  ) : (
    <EmptyState
      icon="receipt-outline"
      title="Abhi koi bill nahi hai"
      message="Naya bill banane ke baad woh yahan nazar aayega."
      actionLabel="Naya bill banayein"
      onAction={() => router.push('/bill')}
    />
  );

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Bills
        </Text>
        <Text style={styles.count}>{`${list.rows.length} bills`}</Text>
      </View>
      <FlatList
        data={list.error ? [] : list.rows}
        keyExtractor={(b) => b.id}
        ListHeaderComponent={<SearchBar placeholder="Bill number ya customer search karein" value={search} onChangeText={setSearch} />}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <BillCard bill={item} showDate />}
        refreshing={false}
        onRefresh={list.reload}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  count: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.small },
  list: { gap: spacing.md, padding: spacing.xl },
}));
