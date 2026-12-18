import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useServices } from '@/data/ServicesProvider';
import { useCartStore } from '@/state/cartStore';
import { Button, Card, Screen } from '@/shared/ui';
import { fonts, makeStyles, spacing } from '@/shared/theme';

type TablePage = { rows: Record<string, unknown>[]; total: number };

export default function DatabaseScreen() {
  const styles = useStyles();
  const { database } = useServices();
  const [tables, setTables] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<TablePage>({ rows: [], total: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refreshTables = useCallback(async () => {
    try { setTables(await database.listTables()); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Tables load nahi ho sake.'); }
  }, [database]);
  useEffect(() => {
    let active = true;
    void database.listTables().then((items) => { if (active) setTables(items); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Tables load nahi ho sake.'); });
    return () => { active = false; };
  }, [database]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    void database.readRows(selected, page).then((value) => {
      if (active) { setResult(value); setError(''); }
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Rows load nahi ho saki.');
    });
    return () => { active = false; };
  }, [database, selected, page, refresh]);

  const flush = () => Alert.alert(
    'Local database flush karein?',
    'Phone par shops, bills, products aur settings delete ho jayengi. Cloud data delete nahi hoga. Pehle cloud sync disable karein.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Flush', style: 'destructive', onPress: () => {
        setBusy(true);
        void database.flush().then(() => {
          useCartStore.getState().reset();
          Alert.alert('Database clear ho gaya', 'Nayi shop setup karein.');
          router.replace('/shop-setup');
        }).catch((err: unknown) => Alert.alert('Flush nahi hua', err instanceof Error ? err.message : 'Dobara try karein.'))
          .finally(() => setBusy(false));
      } },
    ],
  );

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">Local database</Text>
        <Text style={styles.text}>Developer only · 50 rows per page</Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
        <Button label="Refresh tables" variant="secondary" onPress={() => { void refreshTables(); setRefresh((n) => n + 1); }} />
        <Button label="Flush local database" variant="danger" onPress={flush} loading={busy} />
        {error ? <Text style={styles.text} accessibilityRole="alert">{error}</Text> : null}
        {tables.map((table) => (
          <Button key={table} label={table} variant={selected === table ? 'primary' : 'secondary'}
            onPress={() => { setResult({ rows: [], total: 0 }); setPage(0); setSelected(table); setRefresh((n) => n + 1); }} />
        ))}
        {selected ? <View style={styles.rows}>
          <Text style={styles.title}>{selected} ({result.total} rows)</Text>
          {result.rows.length === 0 ? <Text style={styles.text}>Koi row nahi.</Text> : null}
          {result.rows.map((row, index) => (
            <Card key={`${page}-${index}`}><Text style={styles.text} selectable>{JSON.stringify(row, null, 2)}</Text></Card>
          ))}
          <Button label="Previous" variant="secondary" disabled={page === 0} onPress={() => setPage((n) => n - 1)} />
          <Button label="Next" variant="secondary" disabled={(page + 1) * 50 >= result.total} onPress={() => setPage((n) => n + 1)} />
        </View> : null}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  rows: { gap: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: 20 },
  text: { color: colors.ink, fontFamily: fonts.body },
}));
