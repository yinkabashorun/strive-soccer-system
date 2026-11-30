import { useEffect, type ReactNode } from "react";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { tick } from "./feel";
import { HOME_MOTION } from "./count-up";

// A done mark that has just been earned pops into place: from nothing to a
// touch past full size and back (the film's done dot, Home at 42 s;
// src/count-up.ts overshoot is the same curve), with a light tick. It pops
// when `pop` turns true, on its first draw or later (a mark drawn while the
// screen was out of view pops once the player is looking). With Reduce
// Motion it fades in where it stands, nothing grows.
export function PopIn({ pop, still, children }: { pop: boolean; still: boolean; children: ReactNode }) {
  const k = useSharedValue(pop ? 0 : 1);
  useEffect(() => {
    if (!pop) return;
    k.value = withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(1, { duration: still ? 220 : HOME_MOTION.popMs, easing: still ? Easing.linear : Easing.out(Easing.back(1.4)) })
    );
    tick();
  }, [pop, still, k]);
  const style = useAnimatedStyle(() => (still ? { opacity: k.value } : { transform: [{ scale: Math.max(0, k.value) }] }), [still]);
  return <Animated.View style={style}>{children}</Animated.View>;
}
