import { useCallback, useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { useServices } from '@/data/ServicesProvider';
import type { CloudStatus } from '@/data/sync/cloud';
import { describeError } from '@/domain/apiError';
import { Button, Card, TextField } from '@/shared/ui';
import { fontSizes, fontWeights, fonts, makeStyles, radii, spacing } from '@/shared/theme';

/** Task 17: cloud backup. First phone turns it on; a second phone joins with the code. */
export default function CloudCard() {
  const styles = useStyles();
  const { cloud } = useServices();
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const refresh = useCallback(() => cloud.status().then(setStatus).catch(() => {}), [cloud]);
  useEffect(() => void refresh(), [refresh]);

  const run = async (name: string, job: () => Promise<CloudStatus>, done: string) => {
    if (busy) return;
    setBusy(name);
    setNote('');
    try {
      setStatus(await job());
      setNote(done);
    } catch (err) {
      setNote(err instanceof Error && !('kind' in err) ? err.message : describeError(err));
      void refresh();
    } finally {
      setBusy(null);
    }
  };

  const turnOff = () =>
    Alert.alert('Disable cloud backup?', 'Your local data will remain on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disable on this device', onPress: () => void run('off', () => cloud.disable(false), 'Cloud backup disabled.') },
      {
        text: 'Delete cloud data',
        style: 'destructive',
        onPress: () => void run('off', () => cloud.disable(true), 'Cloud data deleted.'),
      },
    ]);

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">Cloud backup</Text>
      {!status?.enabled ? (
        <>
          <Text style={styles.body}>
            Back up your bills and access your shop on another device.
          </Text>
          <Button label="Enable Cloud Backup" loading={busy === 'on'} onPress={() => void run('on', cloud.enable, 'Cloud backup enabled.')} />
          <TextField label="Device linking code" value={joinCode} onChangeText={setJoinCode} autoCapitalize="none" autoCorrect={false}
            hint="Find the linking code in Backup & Sync on your other device." />
          <Button label="Link Device" variant="secondary" loading={busy === 'join'} disabled={!joinCode.trim()}
            onPress={() => void run('join', () => cloud.join(joinCode), 'Device linked.')} />
        </>
      ) : (
        <>
          <Text style={styles.body}>
            {status.pending > 0 ? `${status.pending} changes pending. ` : 'All changes synced. '}
            {status.lastSync ? `Last sync: ${new Date(status.lastSync).toLocaleString()}` : 'Not synced yet.'}
          </Text>
          <Button label="Sync Now" loading={busy === 'sync'} onPress={() => void run('sync', cloud.syncNow, 'Sync complete.')} />
          <Button label={showCode ? 'Hide Code' : 'Show Linking Code'} variant="secondary" onPress={() => setShowCode((v) => !v)} />
          {showCode && status.code ? (
            <Text selectable style={styles.code} accessibilityLabel="Shop linking code">{status.code}</Text>
          ) : null}
          <Button label="Disable Cloud Backup" variant="secondary" onPress={turnOff} />
        </>
      )}
      {note ? <Text style={styles.note} accessibilityLiveRegion="polite">{note}</Text> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { borderRadius: radii.xl, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.ink, fontFamily: fonts.heading, fontSize: fontSizes.bodyLarge, fontWeight: fontWeights.semibold },
  body: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption, lineHeight: 18 },
  code: { color: colors.ink, fontFamily: fonts.body, fontSize: fontSizes.caption, padding: spacing.sm },
  note: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: fontSizes.caption },
}));
