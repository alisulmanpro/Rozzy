import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { useServices } from '@/data/ServicesProvider';
import { useSessionActions } from '@/state/useSessionActions';
import { useSessionStore } from '@/state/sessionStore';
import { Button, Card, Screen, TextField } from '@/shared/ui';
import Avatar from '@/shared/ui/Avatar';
import { fontSizes, fontWeights, fonts, makeStyles, spacing, useTheme } from '@/shared/theme';

import { useProfile } from './useProfile';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Dobara koshish karein.');

export default function ProfileScreen() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const { account, device } = useServices();
  const session = useSessionActions();
  const shop = useSessionStore((s) => s.shop);
  const { profile, error, reload } = useProfile();
  // null = not edited yet, so the field follows what was loaded
  const [fullName, setFullName] = useState<string | null>(null);
  const [shopName, setShopName] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'photo' | 'delete' | null>(null);

  const name = fullName ?? profile?.fullName ?? '';
  const nameOfShop = shopName ?? shop?.name ?? '';
  const nameChanged = !!profile && name.trim() !== profile.fullName;
  const shopChanged = !!shop && nameOfShop.trim() !== shop.name;

  const run = async (kind: 'save' | 'photo' | 'delete', title: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await task();
    } catch (e) {
      Alert.alert(title, message(e));
    } finally {
      setBusy(null);
    }
  };

  const changePhoto = () =>
    run('photo', 'Photo save nahi hui', async () => {
      const photo = await device.pickPhoto();
      if (!photo) return;
      await account.updatePhoto(photo);
      await reload();
    });

  const save = () =>
    run('save', 'Save nahi hua', async () => {
      if (!name.trim() && nameChanged) throw new Error('Full name likhein.');
      if (!nameOfShop.trim()) throw new Error('Shop name likhein.');
      if (nameChanged) await account.updateFullName(name);
      if (shopChanged) await session.updateShopName(nameOfShop);
      await reload();
      setFullName(null);
      setShopName(null);
      Alert.alert('Profile', 'Save ho gaya.');
    });

  const confirmLogout = () =>
    Alert.alert('Logout', 'Aap ke bills is phone par mehfooz rahenge.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => void session.logout().catch((e) => Alert.alert('Logout nahi hua', message(e))) },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      'Delete Account',
      'Aap ka account, profile, dukaan aur is phone ka saara data (bills, products, customers) hamesha ke liye delete ho jayega.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void run('delete', 'Account delete nahi hua', () => session.deleteAccount()) },
      ],
    );

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={24} color={colors.violet} />
            <Text style={styles.title}>Profile</Text>
          </Pressable>

          <View style={styles.center}>
            <Avatar uri={profile?.photoUrl ?? null} name={name || nameOfShop} />
            <Button label="Photo badlein" variant="ghost" loading={busy === 'photo'} disabled={!profile} onPress={changePhoto} />
            {profile?.email ? <Text style={styles.caption}>{profile.email}</Text> : null}
          </View>

          {error ? (
            <Card>
              <Text style={styles.caption}>{error}</Text>
              <Button label="Dobara try karein" variant="secondary" onPress={() => void reload()} />
            </Card>
          ) : null}

          <TextField label="Full name" value={name} onChangeText={setFullName} editable={!!profile} autoCapitalize="words" maxLength={100} />
          <TextField label="Shop name" value={nameOfShop} onChangeText={setShopName} autoCapitalize="words" maxLength={100} />
          <Button label="Save" loading={busy === 'save'} disabled={!nameChanged && !shopChanged} onPress={save} />

          <Button label="Logout" variant="secondary" onPress={confirmLogout} style={styles.logout} />
          <Button label="Delete Account" variant="danger" loading={busy === 'delete'} onPress={confirmDelete} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  back: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.display, fontWeight: fontWeights.bold },
  center: { alignItems: 'center', gap: spacing.sm },
  caption: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  logout: { marginTop: spacing.xxl },
}));
