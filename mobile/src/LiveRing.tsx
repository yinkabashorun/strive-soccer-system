import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { color } from "./theme";

// TRAINING NOW (122): a friend's face with a live gold ring that breathes
// while their clock runs. Gold, because it is work being put in right now.
export function LiveRing({ size, children }: { size: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!reduce) glow.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [reduce, glow]);
  const breathe = useAnimatedStyle(() => ({ opacity: 0.45 + glow.value * 0.55, transform: [{ scale: 1 + glow.value * 0.06 }] }));
  const outer = size + 10;
  return (
    <View style={{ width: outer, height: outer, alignItems: "center", justifyContent: "center" }}>
      <Animated.View pointerEvents="none" style={[styles.halo, { width: outer, height: outer, borderRadius: outer / 2 }, breathe]} />
      <View style={[styles.ring, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: { position: "absolute", borderWidth: 2, borderColor: color.gold },
  ring: { alignItems: "center", justifyContent: "center", borderWidth: 2.5, borderColor: color.gold },
});
