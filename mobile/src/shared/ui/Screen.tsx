import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Edge } from 'react-native-safe-area-context';

import { makeStyles } from '@/shared/theme';

type ScreenProps = {
  children: ReactNode;
  edges?: readonly Edge[];
  style?: StyleProp<ViewStyle>;
};

export default function Screen({
  children,
  edges = ['top', 'bottom'],
  style,
}: ScreenProps) {
  const styles = useStyles();
  return (
    <SafeAreaView edges={edges} style={[styles.safeArea, style]}>
      {children}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  safeArea: { flex: 1, backgroundColor: colors.background },
}));
