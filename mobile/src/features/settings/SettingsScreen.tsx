import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Button, Card, Screen } from '@/shared/ui';
import { fonts, makeStyles, spacing, useTheme } from '@/shared/theme';
import { useServices } from '@/data/ServicesProvider';
import { useSessionActions } from '@/state/useSessionActions';
import type { Shop } from '@/domain/records';

import CloudCard from './components/CloudCard';
import PrivacyCard from './components/PrivacyCard';

type Section = 'profile' | 'voice' | 'backup' | 'privacy' | 'terms' | 'support' | 'about';

export default function SettingsScreen() {
  const services = useServices();
  const session = useSessionActions();
  const styles = useStyles();
  const { colors } = useTheme();
  const [shop, setShop] = useState<Shop | null>(null);
  const [section, setSection] = useState<Section | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      services.shops.getActive()
        .then((value) => { if (active) setShop(value); })
        .catch(() => {});
      return () => { active = false; };
    }, [services])
  );

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Your shop data will remain on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await session.logout();
            } catch {
              Alert.alert('Unable to sign out', 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const titles: Record<Section, string> = {
    profile: 'Shop Profile',
    voice: 'Voice Assistant',
    backup: 'Backup & Sync',
    privacy: 'Privacy Policy',
    terms: 'Terms & Conditions',
    support: 'Help & Support',
    about: 'About Rozzy',
  };

  const menu = (
    key: Section,
    icon: React.ComponentProps<typeof Ionicons>['name'],
    subtitle: string
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titles[key]}
      onPress={() => setSection(key)}
      style={styles.menuRow}
    >
      <View style={styles.iconBox}>
        <Ionicons name={icon} size={23} color={colors.violet} />
      </View>
      <View style={styles.menuText}>
        <Text style={styles.menuTitle}>{titles[key]}</Text>
        <Text style={styles.caption}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={19} color={colors.textCaption} />
    </Pressable>
  );

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {section ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSection(null)}
              style={styles.back}
            >
              <Ionicons name="arrow-back" size={24} color={colors.violet} />
              <Text style={styles.backText}>Settings</Text>
            </Pressable>
            <Text style={styles.title}>{titles[section]}</Text>

            {section === 'profile' && (
              <Card>
                <Text style={styles.menuTitle}>Shop Name</Text>
                <Text style={styles.body}>{shop?.name || 'Not available'}</Text>
                <Text style={styles.menuTitle}>City</Text>
                <Text style={styles.body}>{shop?.city || 'Not specified'}</Text>
              </Card>
            )}

            {section === 'voice' && (
              <Card>
                <Text style={styles.menuTitle}>Assistant Language</Text>
                <Text style={styles.body}>Urdu</Text>
                <Text style={styles.menuTitle}>Target Voice</Text>
                <Text style={styles.body}>Female</Text>
                <Text style={styles.menuTitle}>Wake Phrase</Text>
                <Text style={styles.body}>Hello Rozzy</Text>
                <Text style={styles.caption}>
                  Automatic voice activation is under development.
                </Text>
              </Card>
            )}

            {section === 'backup' && <CloudCard />}

            {section === 'privacy' && (
              <>
                <Card>
                  <Text style={styles.menuTitle}>Your Data</Text>
                  <Text style={styles.body}>
                    Rozzy stores billing data locally. Optional cloud backup
                    and data-sharing preferences can be managed here.
                  </Text>
                  <Text style={styles.caption}>
                    Preliminary privacy notice. Full policy pending review.
                  </Text>
                </Card>
                <PrivacyCard />
              </>
            )}

            {section === 'terms' && (
              <Card>
                <Text style={styles.menuTitle}>Development Preview</Text>
                <Text style={styles.body}>
                  Review items, quantities and prices before confirming bills.
                  Voice recognition may make mistakes.
                </Text>
                <Text style={styles.caption}>
                  Full terms and conditions are pending approval.
                </Text>
              </Card>
            )}

            {section === 'support' && (
              <Card>
                <Text style={styles.menuTitle}>Getting Started</Text>
                <Text style={styles.body}>
                  Rozzy is being developed for hands-free billing.
                  Previous bills are available in the Bills tab.
                </Text>
                <Text style={styles.menuTitle}>Voice Activation</Text>
                <Text style={styles.body}>
                  Native voice features require a compatible Android build.
                </Text>
                <Text style={styles.caption}>
                  Official support contact will be added when available.
                </Text>
              </Card>
            )}

            {section === 'about' && (
              <Card>
                <Text style={styles.menuTitle}>ROZZY</Text>
                <Text style={styles.body}>
                  Your AI voice assistant for fast and hands-free billing.
                </Text>
                <Text style={styles.caption}>Version 0.1.0</Text>
              </Card>
            )}
          </>
        ) : (
          <>
            <Text style={styles.title}>Settings</Text>

            <Card>
              {menu('profile', 'person-outline', 'Your shop details')}
            </Card>

            <Text style={styles.sectionLabel}>Preferences</Text>
            <Card>
              {menu('voice', 'mic-outline', 'Urdu voice and activation')}
              <View style={styles.divider} />
              {menu('backup', 'cloud-outline', 'Manage your billing data')}
            </Card>

            <Text style={styles.sectionLabel}>Help & Legal</Text>
            <Card>
              {menu('privacy', 'shield-checkmark-outline', 'Data and privacy preferences')}
              <View style={styles.divider} />
              {menu('terms', 'document-text-outline', 'Usage terms')}
              <View style={styles.divider} />
              {menu('support', 'headset-outline', 'Find help with Rozzy')}
              <View style={styles.divider} />
              {menu('about', 'information-circle-outline', 'App information')}
            </Card>


            <Button label="Sign Out" variant="secondary" onPress={handleLogout} />
            <Text style={styles.version}>ROZZY - Version 0.1.0</Text>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  content: {
    gap: 16,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  title: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 30,
    fontWeight: '700',
  },
  sectionLabel: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.violetTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { flex: 1, gap: 3 },
  menuTitle: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '600',
  },
  caption: {
    color: colors.textCaption,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
  },
  body: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 22,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: 5,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backText: { color: colors.violet, fontSize: 15 },
  version: {
    color: colors.textCaption,
    fontSize: 12,
    textAlign: 'center',
  },
}));
