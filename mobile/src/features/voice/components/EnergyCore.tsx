import { brandColors } from '@/shared/theme/brandColors';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

type OrbMode = 'idle' | 'listening' | 'processing' | 'speaking' | 'success';

type EnergyCoreProps = {
  mode?: OrbMode;
  audioLevel: number;
  isListening: boolean;
};

export default function EnergyCore({
  audioLevel,
  isListening,
  mode = isListening ? 'listening' : 'idle',
}: EnergyCoreProps) {
  const [float] = useState(() => new Animated.Value(0));
  const [blink] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: -10,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [float]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(3500),
        Animated.timing(blink, {
          toValue: 0.1,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(blink, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [blink]);

  const [motion] = useState(() => new Animated.Value(0));

  useEffect(() => {
    motion.setValue(0);

    const animation = Animated.loop(
      Animated.timing(motion, {
        toValue: 1,
        duration: mode === 'processing' ? 1100 : 850,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    animation.start();
    return () => animation.stop();
  }, [motion, mode]);

  const rotation = motion.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const scale = mode === 'listening'
    ? 1 + Math.max(0, Math.min(1, audioLevel)) * 0.08
    : 1;

  return (
    <View style={styles.container}>
      <View style={styles.shadow} />
      <Animated.View style={[
        styles.character,
        { transform: [{ translateY: float }, { scale }] },
      ]}>
        <View style={styles.halo} />
        <View style={styles.backRing} />

        <LinearGradient
          colors={
            mode === 'success'
              ? [brandColors.orbSuccess1, brandColors.orbSuccess2, brandColors.orbSuccess3, brandColors.orbSuccess4, brandColors.orbSuccess5]
              : mode === 'processing'
                ? [brandColors.orbProcessing1, brandColors.orbProcessing2, brandColors.orbProcessing3, brandColors.orbProcessing4, brandColors.orbProcessing5]
                : [brandColors.orbColor1, brandColors.orbColor2, brandColors.orbColor3, brandColors.orbColor4, brandColors.orbColor5]
          }
          locations={[0, 0.18, 0.42, 0.72, 1]}
          start={{ x: 0.08, y: 0.05 }}
          end={{ x: 0.85, y: 1 }}
          style={styles.sphere}
        >
          <View style={styles.innerRim} />
          <View style={styles.reflection} />
          <View style={styles.sparkle} />
          <View style={styles.bottomGlow} />

          {mode === 'idle' ? (
            <>
              <Animated.View style={[
                styles.face,
                { transform: [{ scaleY: blink }] },
              ]}>
                <View style={styles.eye} />
                <View style={styles.eye} />
              </Animated.View>
              <View style={styles.cheekLeft} />
              <View style={styles.cheekRight} />
              <View style={styles.smile} />
            </>
          ) : mode === 'success' ? (
            <View style={styles.checkmark} />
          ) : mode === 'processing' ? (
            <Animated.View style={[
              styles.energyRing,
              { transform: [{ rotate: rotation }] },
            ]} />
          ) : (
            <View style={styles.waveform}>
              {[18, 34, 50, 34, 18].map((height, index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.waveBar,
                    {
                      height,
                      transform: [{
                        scaleY: motion.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange: index % 2 === 0
                            ? [0.45, 1.2, 0.45]
                            : [1.1, 0.4, 1.1],
                        }),
                      }],
                    },
                  ]}
                />
              ))}
            </View>
          )}
        </LinearGradient>

        <View style={styles.frontRing} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  waveBar: {
    width: 7,
    borderRadius: 8,
    backgroundColor: brandColors.orbColor11,
  },
  energyRing: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 12,
    borderTopColor: brandColors.orbEnergy1,
    borderRightColor: brandColors.orbEnergy2,
    borderBottomColor: brandColors.orbEnergy3,
    borderLeftColor: 'transparent',
  },
  checkmark: {
    width: 35,
    height: 65,
    borderRightWidth: 10,
    borderBottomWidth: 10,
    borderColor: brandColors.orbColor11,
    transform: [{ rotate: '45deg' }],
    marginTop: -15,
  },
  container: {
    width: 300,
    maxWidth: '100%',
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },
  character: {
    width: 280,
    height: 250,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: brandColors.orbColor6,
    borderWidth: 2,
    borderColor: brandColors.orbColor7,
  },
  sphere: {
    width: 194,
    height: 194,
    borderRadius: 97,
    borderWidth: 3,
    borderColor: brandColors.orbColor8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerRim: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 2,
    borderColor: brandColors.orbColor9,
  },
  reflection: {
    position: 'absolute',
    top: 20,
    left: 21,
    width: 42,
    height: 15,
    borderRadius: 20,
    backgroundColor: brandColors.orbColor10,
    transform: [{ rotate: '-42deg' }],
  },
  sparkle: {
    position: 'absolute',
    top: 17,
    left: 65,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: brandColors.orbColor11,
  },
  bottomGlow: {
    position: 'absolute',
    bottom: -45,
    width: 160,
    height: 90,
    borderRadius: 80,
    backgroundColor: brandColors.orbColor12,
  },
  face: {
    flexDirection: 'row',
    gap: 28,
    marginTop: 10,
  },
  eye: {
    width: 25,
    height: 18,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderColor: brandColors.orbColor11,
  },
  smile: {
    width: 20,
    height: 11,
    marginTop: 10,
    borderBottomWidth: 3,
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
    borderColor: brandColors.orbColor13,
  },
  cheekLeft: {
    position: 'absolute',
    top: 113,
    left: 35,
    width: 18,
    height: 8,
    borderRadius: 9,
    backgroundColor: brandColors.orbColor14,
  },
  cheekRight: {
    position: 'absolute',
    top: 113,
    right: 35,
    width: 18,
    height: 8,
    borderRadius: 9,
    backgroundColor: brandColors.orbColor14,
  },
  backRing: {
    position: 'absolute',
    width: 268,
    height: 84,
    borderRadius: 140,
    borderWidth: 7,
    borderColor: brandColors.orbColor15,
    transform: [{ rotate: '-14deg' }],
    top: 105,
  },
  frontRing: {
    position: 'absolute',
    width: 268,
    height: 84,
    borderRadius: 140,
    borderWidth: 6,
    borderTopColor: 'transparent',
    borderLeftColor: brandColors.orbColor16,
    borderRightColor: brandColors.orbColor17,
    borderBottomColor: brandColors.orbColor18,
    transform: [{ rotate: '-14deg' }],
    top: 105,
  },
  shadow: {
    position: 'absolute',
    bottom: 12,
    width: 130,
    height: 18,
    borderRadius: 65,
    backgroundColor: brandColors.orbColor19,
  },
});
