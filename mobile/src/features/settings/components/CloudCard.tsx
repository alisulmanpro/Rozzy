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
    Alert.alert('Cloud backup band karein?', 'Aap ke phone ka data wahin rahega.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sirf is phone par band', onPress: () => void run('off', () => cloud.disable(false), 'Cloud backup band ho gaya.') },
      {
        text: 'Cloud se bhi mita dein',
        style: 'destructive',
        onPress: () => void run('off', () => cloud.disable(true), 'Cloud se aap ka data mita diya gaya.'),
      },
    ]);

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">Cloud backup</Text>
      {!status?.enabled ? (
        <>
          <Text style={styles.body}>
            Phone kho jaye to bhi bills aur udhaar mehfooz. Doosre phone par bhi isi dukaan ka kaam chal sakta hai.
          </Text>
          <Button label="Cloud backup chalayein" loading={busy === 'on'} onPress={() => void run('on', cloud.enable, 'Cloud backup chal gaya.')} />
          <TextField label="Doosre phone ka code" value={joinCode} onChangeText={setJoinCode} autoCapitalize="none" autoCorrect={false}
            hint="Pehle phone par Settings > Cloud backup > Code dikhayein" />
          <Button label="Is dukaan se judein" variant="secondary" loading={busy === 'join'} disabled={!joinCode.trim()}
            onPress={() => void run('join', () => cloud.join(joinCode), 'Dukaan jud gayi.')} />
        </>
      ) : (
        <>
          <Text style={styles.body}>
            {status.pending > 0 ? `${status.pending} badlaw bhejna baqi hain. ` : 'Sab kuch bhej diya gaya hai. '}
            {status.lastSync ? `Aakhri sync: ${new Date(status.lastSync).toLocaleString()}` : 'Abhi sync nahi hua.'}
          </Text>
          <Button label="Abhi sync karein" loading={busy === 'sync'} onPress={() => void run('sync', cloud.syncNow, 'Sync ho gaya.')} />
          <Button label={showCode ? 'Code chhupayein' : 'Code dikhayein (doosra phone jodne ke liye)'} variant="secondary" onPress={() => setShowCode((v) => !v)} />
          {showCode && status.code ? (
            <Text selectable style={styles.code} accessibilityLabel="Dukaan ka code">{status.code}</Text>
          ) : null}
          <Button label="Cloud backup band karein" variant="secondary" onPress={turnOff} />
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
