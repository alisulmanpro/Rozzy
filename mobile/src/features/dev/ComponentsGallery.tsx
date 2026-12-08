/**
 * Every shared/ui part on one screen (Task 9), in the current theme.
 * Switch the phone to dark mode and check that nothing is hard to read.
 * Also shows Urdu text in Noto Nastaliq, right to left.
 */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';

import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  LoadingList,
  Screen,
  SearchBar,
  SegmentedControl,
  Sheet,
  TextField,
} from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, spacing, useTheme, type ThemeColors } from '@/shared/theme';

const SWATCHES: (keyof ThemeColors)[] = ['background', 'surface', 'ink', 'textSecondary', 'violet', 'success', 'danger', 'warning'];

export default function ComponentsGallery() {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const [text, setText] = useState('');
  const [segment, setSegment] = useState('Cash');
  const [chip, setChip] = useState('kg');
  const [sheet, setSheet] = useState(false);

  const section = (title: string) => (
    <Text style={styles.section} accessibilityRole="header">
      {title}
    </Text>
  );

  return (
    <Screen>
      <View style={styles.top}>
        <IconButton icon="chevron-back" label="Wapas" onPress={() => router.back()} />
        <Text style={styles.title}>Components ({scheme})</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {section('Colors')}
        <View style={styles.row}>
          {SWATCHES.map((key) => (
            <View key={key} style={styles.swatchBox}>
              <View style={[styles.swatch, { backgroundColor: colors[key] }]} />
              <Text style={styles.caption}>{key}</Text>
            </View>
          ))}
        </View>

        {section('Buttons')}
        <Button label="Primary" onPress={() => {}} />
        <Button label="Secondary" variant="secondary" onPress={() => {}} />
        <Button label="Danger" variant="danger" onPress={() => {}} />
        <Button label="Ghost" variant="ghost" onPress={() => {}} />
        <Button label="Loading" loading onPress={() => {}} />
        <Button label="Disabled" disabled onPress={() => {}} />
        <View style={styles.row}>
          <IconButton icon="add" variant="filled" label="Add" onPress={() => {}} />
          <IconButton icon="trash-outline" color="danger" label="Delete" onPress={() => {}} />
          <IconButton icon="mic" variant="filled" label="Mic" onPress={() => {}} />
        </View>

        {section('Inputs')}
        <TextField label="Naam" value={text} onChangeText={setText} placeholder="Misal: Aata" />
        <TextField label="Rate" value="abc" error="Sahi rate enter karein." onChangeText={() => {}} />
        <SearchBar placeholder="Search karein..." value={text} onChangeText={setText} />
        <SegmentedControl options={['Cash', 'Partial', 'Udhaar']} value={segment} onChange={setSegment} />
        <View style={styles.row}>
          {['kg', 'gram', 'litre'].map((u) => (
            <Chip key={u} label={u} selected={chip === u} onPress={() => setChip(u)} />
          ))}
          <Chip label="atta" removable onPress={() => {}} />
        </View>

        {section('Lists and cards')}
        <ListRow title="Cheeni" subtitle="Rs 150 / kg · Stock 25" trailing={<Badge label="Low" variant="orange" />} onPress={() => {}} />
        <Card>
          <Text style={styles.body}>A card with text.</Text>
        </Card>

        {section('States')}
        <LoadingList rows={2} />
        <EmptyState title="Koi product nahi" message="Pehla product add karein." actionLabel="Add" onAction={() => {}} />
        <ErrorState message="Server se rabta nahi ho saka." onRetry={() => {}} />

        {section('Urdu (Noto Nastaliq, RTL)')}
        <Text style={styles.urdu}>دو کلو چینی اور ایک لیٹر دودھ</Text>

        <Button label="Sheet kholein" variant="secondary" onPress={() => setSheet(true)} />
      </ScrollView>
      <Sheet visible={sheet} title="Sheet" onClose={() => setSheet(false)}>
        <Text style={styles.body}>Neeche se aane wala panel.</Text>
        <Button label="Theek hai" onPress={() => setSheet(false)} />
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.heading, fontWeight: fontWeights.bold },
  content: { padding: spacing.xl, gap: spacing.md },
  section: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold, marginTop: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  swatchBox: { alignItems: 'center', gap: 4, width: 72 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.borderCard },
  caption: { color: colors.textCaption, fontSize: 11 },
  body: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.body },
  urdu: { color: colors.ink, fontFamily: fonts.urdu, fontSize: 20, lineHeight: 44, writingDirection: 'rtl', textAlign: 'right' },
}));
