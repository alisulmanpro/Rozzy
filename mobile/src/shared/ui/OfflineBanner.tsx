import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Text, View } from 'react-native';

import { useOnline } from '@/shared/hooks/useOnline';
import { fontSizes, fonts, makeStyles, spacing, useTheme } from '@/shared/theme';

/** A thin bar when the server cannot be reached. Bills still work; voice needs the server. */
export default function OfflineBanner() {
  const online = useOnline();
  const styles = useStyles();
  const { colors } = useTheme();
  if (online !== false) return null;

  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={16} color={colors.orangeText} />
      <Text style={styles.text}>Server se rabta nahi. Bill ban sakte hain, voice abhi nahi chalegi.</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.warningTint,
    borderBottomWidth: 1,
    borderBottomColor: colors.orangeBorder,
  },
  text: { flex: 1, color: colors.orangeText, fontFamily: fonts.body, fontSize: fontSizes.caption },
}));
