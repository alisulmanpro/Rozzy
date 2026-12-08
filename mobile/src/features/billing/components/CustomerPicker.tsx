import { useState } from 'react';
import { Text, View } from 'react-native';

import { useServices } from '@/data/ServicesProvider';
import type { CustomerRecord } from '@/domain/records';
import { useSearchList } from '@/shared/hooks/useSearchList';
import { Button, ErrorState, ListRow, SearchBar } from '@/shared/ui';
import { makeStyles, radii, spacing } from '@/shared/theme';

import { useBillStyles } from './billStyles';

type Props = {
  selected: CustomerRecord | null;
  onSelect: (customer: CustomerRecord | null) => void;
};

/** Pick who the bill is for. Needed for udhaar. */
export default function CustomerPicker({ selected, onSelect }: Props) {
  const shared = useBillStyles();
  const styles = useStyles();
  const { customers } = useServices();
  const [search, setSearch] = useState('');
  const list = useSearchList('customers', search, customers.list);

  return (
    <>
      <Text style={shared.sectionTitle} accessibilityRole="header">
        Customer (optional)
      </Text>
      {selected ? (
        <View style={styles.selected}>
          <Text style={[shared.name, styles.flex]} accessibilityLabel={`Customer: ${selected.name}`}>
            {selected.name}
          </Text>
          <Button label="Change" variant="ghost" onPress={() => onSelect(null)} accessibilityLabel="Customer badlein" />
        </View>
      ) : (
        <>
          <SearchBar placeholder="Customer search karein..." value={search} onChangeText={setSearch} />
          {list.error ? (
            <ErrorState message={list.error} onRetry={list.reload} />
          ) : list.rows.length === 0 && !list.loading ? (
            <Text style={shared.muted}>{search ? 'Ye customer nahi mila.' : 'Customer list khaali hai.'}</Text>
          ) : (
            <View style={styles.list}>
              {list.rows.slice(0, 5).map((customer) => (
                <ListRow
                  key={customer.id}
                  title={customer.name}
                  subtitle={customer.phone || 'Phone nahi diya'}
                  onPress={() => onSelect(customer)}
                  accessibilityLabel={`${customer.name} chunein`}
                />
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  list: { gap: spacing.xs },
  selected: {
    backgroundColor: colors.violetTint,
    borderRadius: radii.md,
    paddingLeft: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
}));
