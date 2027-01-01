import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { SPLASH, useTheme } from '@/theme/theme';

/**
 * Shown while the saved sign-in is checked. Its first frame is the native
 * launch screen (expo-splash-screen: the logo tile on forest green, app.json),
 * so the hand-off is seamless; then the logo rises, a glow breathes behind it
 * and the name floats up. When `visible` turns false it fades away.
 */
export function AnimatedSplash({ visible, onFirstFrame }: { visible: boolean; onFirstFrame: () => void }) {
  const { scheme } = useTheme();
  // Created once (useState, not a ref: React Native Web lacks useAnimatedValue).
  const [reveal] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    Animated.spring(reveal, { toValue: 1, damping: 16, stiffness: 120, useNativeDriver: true, delay: 60 }).start();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      Animated.loop(Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])).start();
    });
  }, [reveal, glow]);

  useEffect(() => {
    if (visible) return;
    Animated.timing(fade, { toValue: 0, duration: 420, easing: Easing.out(Easing.ease), useNativeDriver: true }).start(() => setMounted(false));
  }, [visible, fade]);

  if (!mounted) return null;
  const background = scheme === 'dark' ? SPLASH.dark : SPLASH.light;

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: background, opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) }] }]}
      onLayout={onFirstFrame}
      accessibilityLabel="EntraSave"
    >
      <Animated.View
        style={[styles.glow, {
          opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, 0.45] }),
          transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.08] }) }],
        }]}
      />
      <Animated.View style={{ transform: [
        { translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) },
        { scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) },
      ] }}>
        <Image source={require('../../assets/brand/splash-logo.png')} style={styles.logo} />
      </Animated.View>
      <Animated.View style={[styles.words, {
        opacity: reveal,
        transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [86, 72] }) }],
      }]}>
        <Text style={styles.name}>EntraSave</Text>
        <Text style={styles.tagline}>Your money, made simple.</Text>
      </Animated.View>
      <View style={styles.spinnerSpace} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  glow: { position: 'absolute', width: 360, height: 360, borderRadius: 180, backgroundColor: SPLASH.glow },
  logo: { width: 120, height: 120 },
  words: { position: 'absolute', alignItems: 'center', gap: 6 },
  name: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', letterSpacing: -0.5 },
  tagline: { color: 'rgba(255,255,255,0.75)', fontSize: 16, fontWeight: '500' },
  spinnerSpace: { position: 'absolute', bottom: 56 },
});
