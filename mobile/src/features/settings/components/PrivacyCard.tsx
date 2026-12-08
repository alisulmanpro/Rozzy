import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { useServices } from '@/data/ServicesProvider';
import { Card } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing, useTheme } from '@/shared/theme';

/** Task 16: anonymous usage numbers and crash reports. On by default, one switch to turn them off. */
export default function PrivacyCard() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { telemetry } = useServices();
  const [enabled, setEnabled] = useState(true);
  const [training, setTraining] = useState(false);

  useEffect(() => {
    telemetry.isEnabled().then(setEnabled).catch(() => {});
    telemetry.isTrainingConsent().then(setTraining).catch(() => {});
  }, [telemetry]);

  const change = (value: boolean) => {
    setEnabled(value);
    void telemetry.setEnabled(value).catch(() => setEnabled(!value));
  };

  const changeTraining = (value: boolean) => {
    setTraining(value);
    void telemetry.setTrainingConsent(value).catch(() => setTraining(!value));
  };

  return (
    <>
    <Card style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.title}>Anonymous usage data</Text>
        <Text style={styles.body}>
          App kitni tez chali aur kahan atki, bas itna bhejte hain. Aap ke bill, naam, phone ya awaaz ka text kabhi nahi.
        </Text>
      </View>
      <Switch
        value={enabled}
        onValueChange={change}
        accessibilityLabel="Anonymous usage data bhejna"
        trackColor={{ true: colors.violet, false: colors.borderInput }}
      />
    </Card>
    <Card style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.title}>Rozzy ko behtar banane mein madad</Text>
        <Text style={styles.body}>
          Bill banne par aap ki boli hui line (naam aur phone number hata kar) bheji jaye taake Rozzy aap ki zubaan behtar samjhe.
          Cloud backup chalu ho tab hi kaam karta hai. Default band hai.
        </Text>
      </View>
      <Switch
        value={training}
        onValueChange={changeTraining}
        accessibilityLabel="Boli hui lines training ke liye bhejna"
        trackColor={{ true: colors.violet, false: colors.borderInput }}
      />
    </Card>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { alignItems: 'center', borderRadius: radii.xl, flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  text: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  body: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption, lineHeight: 18 },
}));
