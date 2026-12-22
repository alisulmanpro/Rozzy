import { brandColors } from '@/shared/theme/brandColors';
import { useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSessionActions } from '@/state/useSessionActions';

import EnergyCore from '@/features/voice/components/EnergyCore';
import { fonts, makeStyles } from '@/shared/theme';

export default function LoginScreen() {
  const styles = useStyles();
  const session = useSessionActions();
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleGoogleLogin = async () => {
    if (isSigningIn) return;

    setIsSigningIn(true);

    try {
      const result = await session.loginWithGoogle();

      if (!result) return;

    } catch (error) {
      Alert.alert(
        'Google Sign-In',
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please try again.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const [entrance] = useState(() => new Animated.Value(0));
  const [welcome] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const intro = Animated.spring(entrance, {
      toValue: 1,
      friction: 5,
      tension: 45,
      useNativeDriver: true,
    });

    const greeting = Animated.loop(
      Animated.sequence([
        Animated.timing(welcome, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(welcome, {
          toValue: -1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(welcome, {
          toValue: 0,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.delay(2200),
      ])
    );

    intro.start();
    greeting.start();

    return () => {
      intro.stop();
      greeting.stop();
    };
  }, [entrance, welcome]);

  const rotate = welcome.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-8deg', '0deg', '8deg'],
  });

  const lift = welcome.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-8, 0, -14],
  });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <Image
            source={require('../../../assets/rozzy-logo-transparent.png')}
            style={styles.brandIcon}
            resizeMode="contain"
          />
          <View style={styles.brandDivider} />
          <Text style={styles.brand}>ROZZY</Text>
        </View>

        <View style={styles.content}>
          <Animated.View style={[
            styles.character,
            {
              opacity: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              }),
              transform: [
                { scale: entrance.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.55, 1],
                }) },
                { translateY: lift },
                { rotate },
              ],
            },
          ]}>
            <EnergyCore audioLevel={0} isListening={false} />
          </Animated.View>

          <View style={styles.welcomeBadge}>
            <Text style={styles.welcomeText}>Welcome!</Text>
          </View>

          <Text style={styles.heading}>
            Hello, I&apos;m <Text style={styles.accent}>ROZZY</Text>
          </Text>

          <Text style={styles.description}>
            Your AI voice assistant for fast and hands-free billing.
          </Text>
        </View>

        <View style={styles.bottom}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            onPress={handleGoogleLogin}
            disabled={isSigningIn}
            style={({ pressed }) => [
              styles.googleButton,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Image
              source={require('../../../assets/google-logo.png')}
              style={styles.googleIcon}
              resizeMode="contain"
            />
            <Text style={styles.googleLabel}>
              {isSigningIn ? 'Signing in...' : 'Continue with Google'}
            </Text>
          </Pressable>

          <Text style={styles.preview}>
            Development preview
          </Text>

          <Text style={styles.legal}>
            By continuing, you agree to our
          </Text>

          <View style={styles.legalRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => Alert.alert(
                'Terms & Conditions',
                'Review quantities and prices before confirming bills. Full terms are pending approval.'
              )}
            >
              <Text style={styles.link}>Terms & Conditions</Text>
            </Pressable>

            <Text style={styles.legal}> | </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => Alert.alert(
                'Privacy Policy',
                'Billing data is stored locally. Optional cloud backup and data-sharing controls are available in Settings. Full policy is pending review.'
              )}
            >
              <Text style={styles.link}>Privacy Policy</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, shadows) => ({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 24,
    paddingBottom: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  brandIcon: {
    width: 48,
    height: 60,
  },
  brandDivider: {
    width: 1,
    height: 40,
    backgroundColor: brandColors.loginColor1,
  },
  brand: {
    textAlign: 'center',
    color: brandColors.loginColor2,
    fontFamily: fonts.heading,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  character: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBadge: {
    backgroundColor: colors.violetTint,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 7,
    marginBottom: 16,
  },
  welcomeText: {
    color: colors.violet,
    fontFamily: fonts.body,
    fontWeight: '600',
    fontSize: 13,
  },
  heading: {
    color: colors.ink,
    fontFamily: fonts.heading,
    fontSize: 29,
    fontWeight: '700',
    textAlign: 'center',
  },
  accent: {
    color: brandColors.loginColor3,
  },
  description: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 25,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 300,
  },
  bottom: {
    gap: 14,
    paddingTop: 16,
  },
  googleButton: {
    minHeight: 62,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderCard,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    ...shadows.card,
  },
  googleIcon: {
    width: 24,
    height: 24,
  },
  googleLabel: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '600',
  },
  preview: {
    fontFamily: fonts.body,
    textAlign: 'center',
    color: colors.textCaption,
    fontSize: 11,
  },
  legal: {
    fontFamily: fonts.body,
    textAlign: 'center',
    color: colors.textCaption,
    fontSize: 12,
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  link: {
    fontFamily: fonts.body,
    color: colors.violet,
    fontSize: 12,
    fontWeight: '600',
  },
}));
