import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { Button, Card, Screen, SegmentedControl } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';
import { useServices } from '@/data/ServicesProvider';
import { useSessionActions } from '@/state/useSessionActions';
import type { Shop } from '@/domain/records';

import DeveloperCard from './components/DeveloperCard';
import CloudCard from './components/CloudCard';
import PrivacyCard from './components/PrivacyCard';
import ServerCard from './components/ServerCard';

const logoSource = require('../../../assets/rozzy-logo.png');

export default function SettingsScreen() {
  const services = useServices();
  const session = useSessionActions();
  const styles = useStyles();
  const { colors } = useTheme();
  const [shop, setShop] = useState<Shop | null>(null);
  const [language, setLanguage] = useState('Roman Urdu');
  const [isLoading, setIsLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    try {
      setIsLoading(true);
      const activeShop = await services.shops.getActive();

      if (activeShop) {
        setShop(activeShop);
        setLanguage(activeShop.language || 'Roman Urdu');
      }
    } catch (error) {
      console.error('Settings load error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [services]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings]),
  );

  const handleLanguageChange = async (newLang: string) => {
    setLanguage(newLang);
    if (shop) {
      try {
        await services.shops.updateLanguage(shop.id, newLang);
      } catch (err) {
        console.error('Language update error:', err);
      }
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Kya aap logout karna chahte hain? Dukaan ka sara data phone mein mehfooz rahega.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            try {
              await session.logout();
              router.replace('/login');
            } catch (err) {
              console.error('Logout error:', err);
              router.replace('/login');
            }
          },
        },
      ],
    );
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Settings</Text>

        {isLoading ? (
          <Card style={styles.profileCard}>
            <ActivityIndicator size="small" color={colors.violet} />
            <Text style={styles.profileMeta}>Settings load ho rahi hain...</Text>
          </Card>
        ) : (
          <Card style={styles.profileCard}>
            <Image source={logoSource} style={styles.profileLogo} />
            <View style={styles.profileDetails}>
              <Text style={styles.profileName}>{shop?.name || 'Meri Dukaan'}</Text>
              <Text style={styles.profileMeta}>
                {shop?.city ? `${shop.city} · ` : ''}
                {shop?.language || 'Roman Urdu'}
                {shop?.bill_footer ? ` · "${shop.bill_footer}"` : ''}
              </Text>
            </View>
          </Card>
        )}

        <Card style={styles.settingsCard}>
          <Text style={styles.cardLabel}>Zubaan</Text>
          <SegmentedControl
            options={['Roman Urdu', 'Punjabi']}
            value={language}
            onChange={(val) => void handleLanguageChange(val)}
            height={46}
          />
        </Card>

        <Card style={[styles.settingsCard, styles.rowCard]}>
          <View style={styles.printerDetails}>
            <Text style={styles.cardLabel}>Printer</Text>
            <Text style={styles.printerName}>Thermal / Bluetooth Printer</Text>
            <Text style={styles.printerStatus}>Offline ready (Phase 2)</Text>
          </View>
        </Card>

        <CloudCard />

        <PrivacyCard />

        {services.server.editable ? <ServerCard /> : null}

        <Card style={[styles.settingsCard, styles.rowCard]}>
          <View style={styles.backupDetails}>
            <Text style={styles.backupTitle}>Backup aur sync</Text>
            <Text style={styles.backupMeta}>Local SQLite storage active</Text>
          </View>
          <Text style={styles.backupPill}>Offline first</Text>
        </Card>

        <Button label="Logout" variant="secondary" onPress={handleLogout} />

        {__DEV__ ? <DeveloperCard /> : null}

        <Text style={styles.version}>Rozzy v0.1.0 · Dukan ka smart saathi</Text>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  content: { gap: 14, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xxl },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: fontWeights.bold },
  profileCard: {
    alignItems: 'center',
    borderRadius: radii.xl,
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md + 2,
  },
  profileLogo: { borderRadius: radii.sm, height: 48, width: 48 },
  profileDetails: { flex: 1, gap: 2 },
  profileName: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  profileMeta: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  settingsCard: { borderRadius: radii.xl, gap: spacing.md + 2, padding: spacing.lg },
  rowCard: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  cardLabel: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },
  printerDetails: { flex: 1, gap: 3 },
  printerName: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },

  printerStatus: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    fontWeight: fontWeights.semibold,
  },
  backupDetails: { flex: 1, gap: 3 },
  backupTitle: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: fontSizes.bodyLarge,
    fontWeight: fontWeights.semibold,
  },
  backupMeta: { color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption },
  backupPill: {
    backgroundColor: colors.violetTint,
    borderRadius: radii.pill,
    color: colors.violetDeep,
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: fontWeights.semibold,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  version: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
}));
