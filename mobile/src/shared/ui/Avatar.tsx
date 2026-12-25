import { Image, Text, View } from 'react-native';

import { fontSizes, fontWeights, fonts, makeStyles } from '@/shared/theme';

/** Round profile photo; the first letter of the name when there is none. */
export default function Avatar({ uri, name, size = 88 }: { uri: string | null; name: string; size?: number }) {
  const styles = useStyles();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={shape} accessibilityLabel="Profile photo" />;
  return (
    <View style={[styles.fallback, shape]}>
      <Text style={styles.letter}>{name.trim().charAt(0).toUpperCase() || 'R'}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  fallback: { backgroundColor: colors.violetTint, alignItems: 'center', justifyContent: 'center' },
  letter: { color: colors.violet, fontFamily: fonts.heading, fontSize: fontSizes.display, fontWeight: fontWeights.bold },
}));
