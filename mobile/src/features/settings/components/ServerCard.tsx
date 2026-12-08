import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useServices } from '@/data/ServicesProvider';
import { Button, Card, TextField } from '@/shared/ui';
import { fontSizes, fonts, makeStyles, radii, spacing } from '@/shared/theme';

type Feedback = { ok: boolean; text: string } | null;

/** The FastAPI / NLU server address: save, test, reset. */
export default function ServerCard() {
  const styles = useStyles();
  const { server } = useServices();
  const [address, setAddress] = useState(server.defaultUrl);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);

  useEffect(() => {
    server.getUrl().then(setAddress).catch(() => {});
  }, [server]);

  const run = async (kind: 'save' | 'test') => {
    if (busy) return;
    setBusy(kind);
    setFeedback(null);
    try {
      if (kind === 'save') {
        setAddress(await server.setUrl(address));
        setFeedback({ ok: true, text: 'Server address save ho gaya.' });
      } else {
        const res = await server.test(address);
        setFeedback(
          res.ok
            ? { ok: true, text: `Rabta kamiyab! Model: ${res.model ?? 'rozzy_nlu_v3.joblib'} (Status: ${res.status})` }
            : { ok: false, text: `Rabta fail: ${res.error}` },
        );
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Server se rabta nahi ho saka.' });
    } finally {
      setBusy(null);
    }
  };

  const reset = () => {
    setAddress(server.defaultUrl);
    void server.setUrl(server.defaultUrl);
    setFeedback({ ok: true, text: 'Default emulator address set.' });
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.label}>Backend server address (FastAPI / NLU)</Text>
        <Text style={styles.pill}>port 8000</Text>
      </View>
      <TextField
        label="Server address"
        value={address}
        onChangeText={(v) => {
          setAddress(v);
          setFeedback(null);
        }}
        placeholder="http://192.168.1.5:8000"
        autoCapitalize="none"
        autoCorrect={false}
        hint={feedback ? undefined : 'Phone se connect karne ke liye PC ka LAN IP enter karein (e.g. http://192.168.1.5:8000).'}
      />
      <View style={styles.actions}>
        <Button label="Address Save Karein" onPress={() => void run('save')} loading={busy === 'save'} disabled={busy !== null} style={styles.flex} />
        <Button label="Rabta Check Karein" variant="secondary" onPress={() => void run('test')} loading={busy === 'test'} disabled={busy !== null} style={styles.flex} />
      </View>
      {address !== server.defaultUrl ? <Button label="Reset Default" variant="ghost" onPress={reset} /> : null}
      {feedback ? (
        <Text style={[styles.feedback, feedback.ok ? styles.good : styles.bad]} accessibilityLiveRegion="polite">
          {feedback.text}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { borderRadius: radii.xl, gap: spacing.md, padding: spacing.lg },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  label: { flex: 1, color: colors.textCaption, fontFamily: fonts.body, fontSize: fontSizes.caption, fontWeight: '600' },
  pill: {
    color: colors.textSecondary,
    backgroundColor: colors.background,
    borderColor: colors.borderCard,
    borderRadius: radii.sm,
    borderWidth: 1,
    fontSize: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  feedback: { fontFamily: fonts.body, fontSize: fontSizes.caption, padding: spacing.sm, borderRadius: radii.sm },
  good: { color: colors.successText, backgroundColor: colors.successTint },
  bad: { color: colors.dangerText, backgroundColor: colors.dangerTint },
}));
