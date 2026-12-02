import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import { BURST_FLECKS, fleckAt } from "./session-moment";
import { MetalFill } from "./ui";
import { color } from "./theme";

// A few gold flecks around the ring: the reward, nothing more. Gold,
// because it marks something earned (a finished session, a post that went
// up). Never shown with Reduce Motion on (the screens that use it check).
//
// Two ways:
//   default  six flecks arriving in fixed spots around the ring (the post
//            going up, src/PostedMoment.tsx)
//   burst    the film's finish (film.src.js scene 8): eight metal flecks
//            fly out of the ring's centre, spinning, in for a moment and
//            then fading. The parent puts this at the ring's centre.
const FLECKS = [
  { l: 60, t: 150, w: 6, h: 14, r: "30deg" },
  { l: 320, t: 130, w: 5, h: 12, r: "-25deg" },
  { l: 44, t: 300, w: 4, h: 10, r: "60deg" },
  { l: 338, t: 290, w: 6, h: 6, r: "0deg" },
  { l: 110, t: 96, w: 5, h: 5, r: "0deg" },
  { l: 270, t: 84, w: 4, h: 11, r: "15deg" },
] as const;

export function Sparks({ delay = 300, burst, duration = 1200 }: { delay?: number; burst?: boolean; duration?: number }) {
  if (burst) return <Burst delay={delay} duration={duration} />;
  return (
    <>
      {FLECKS.map((f, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          entering={ZoomIn.delay(delay + i * 70).duration(500)}
          style={{ position: "absolute", left: f.l, top: f.t, width: f.w, height: f.h, borderRadius: 2, backgroundColor: color.gold, transform: [{ rotate: f.r }], opacity: 0.85 }}
        />
      ))}
    </>
  );
}

function Burst({ delay, duration }: { delay: number; duration: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration, easing: Easing.linear }));
  }, [p, delay, duration]);
  return (
    <View pointerEvents="none" style={styles.anchor}>
      {BURST_FLECKS.map((f, i) => (
        <Fleck key={i} i={i} w={f.w} h={f.h} round={f.round} p={p} />
      ))}
    </View>
  );
}

function Fleck({ i, w, h, round, p }: { i: number; w: number; h: number; round: boolean; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const f = fleckAt(i, p.value);
    return { opacity: f.opacity, transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: `${f.rotate}deg` }] };
  });
  const r = round ? w / 2 : 2;
  return (
    <Animated.View style={[{ position: "absolute", left: -w / 2, top: -h / 2, width: w, height: h, borderRadius: r, overflow: "hidden", opacity: 0 }, style]}>
      <MetalFill radius={r} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // a point: the flecks are laid out around it
  anchor: { position: "absolute", left: "50%", top: "50%", width: 0, height: 0 },
});
