import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { PROFILE_BEATS } from "./film-motion";
import { tick } from "./feel";
import { useMyPhoto } from "./usePhoto";
import { Label } from "./ui";
import { color, metal } from "./theme";

// A person in the free app: their profile photo, or their initials only
// when there is no photo to show. `uri` is the signed address the server
// sends for a friend (and for the player in a feed or on a board).
export function Avatar({
  uri,
  initials,
  size,
  lit = true,
  ring = false,
}: {
  uri?: string | null;
  initials: string;
  size: number;
  // dim when this person has not trained today (the row of faces)
  lit?: boolean;
  // a bone outline (a locked post's face)
  ring?: boolean;
}) {
  return (
    <View
      style={[
        styles.face,
        { width: size, height: size, borderRadius: size / 2, opacity: lit ? 1 : 0.42 },
        ring ? { borderWidth: 2, borderColor: color.bone } : null,
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="disk" />
      ) : (
        <Label size={Math.max(11, Math.round(size * 0.34))}>{initials}</Label>
      )}
    </View>
  );
}

// The signed-in player's own face: their photo from our own address, kept
// by the phone while it is the same photo (src/usePhoto.ts), with the
// server's signed address as the fallback for the moment before it is read.
export function MyAvatar({ uri, initials, size, ring }: { uri?: string | null; initials: string; size: number; ring?: boolean }) {
  const mine = useMyPhoto();
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2 }, ring ? { borderWidth: 2, borderColor: color.bone } : null]}>
      {mine ? (
        <Image source={mine} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
      ) : uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
      ) : (
        <Label size={Math.max(11, Math.round(size * 0.34))}>{initials}</Label>
      )}
    </View>
  );
}

// The coaches' star beside a name (given and taken away only by a coach):
// drawn, in the gold of things that were earned.
//
// `pop`: on a profile card the star arrives after the level ring has
// closed, a little big and settling, then pulses once more (to 1.3) while a
// soft gold light swells behind it and fades (the video's "the best get a
// star"). The light is drawn, never a shadow. A light tick lands with it.
// Only there: a star in a list or on a post is just drawn. With Reduce
// Motion the star is simply there, no pulse and no light.
export function Star({ size = 13, pop = false }: { size?: number; pop?: boolean }) {
  const star = (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={color.gold} />
    </Svg>
  );
  if (!pop) return star;
  return <PoppingStar size={size}>{star}</PoppingStar>;
}

function PoppingStar({ size, children }: { size: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(reduce ? 1 : 0);
  const glow = useSharedValue(0);
  const B = PROFILE_BEATS;
  useEffect(() => {
    if (reduce) {
      s.value = 1;
      glow.value = 0;
      return;
    }
    s.value = withDelay(
      B.star,
      withSequence(
        withTiming(1, { duration: B.starArrive, easing: Easing.out(Easing.back(1.4)) }),
        withTiming(1.3, { duration: B.pulse, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: B.pulse, easing: Easing.inOut(Easing.quad) })
      )
    );
    glow.value = withDelay(
      B.glowFrom,
      withSequence(withTiming(1, { duration: B.glowFor / 2, easing: Easing.out(Easing.sin) }), withTiming(0, { duration: B.glowFor / 2, easing: Easing.in(Easing.sin) }))
    );
    const t = setTimeout(tick, B.star + Math.round(B.starArrive * 0.6));
    return () => clearTimeout(t);
  }, [reduce, s, glow, B]);
  const starStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, s.value * 3), transform: [{ scale: s.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.7 + 0.3 * glow.value }] }));
  const box = Math.round(size * 3);
  return (
    <View style={{ width: size, height: size }}>
      {!reduce ? (
        <Animated.View pointerEvents="none" style={[{ position: "absolute", width: box, height: box, left: (size - box) / 2, top: (size - box) / 2 }, glowStyle]}>
          <Svg width={box} height={box}>
            <Defs>
              <RadialGradient id="starGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={metal.from} stopOpacity={0.95} />
                <Stop offset="0.45" stopColor={metal.mid} stopOpacity={0.4} />
                <Stop offset="1" stopColor={metal.mid} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={box / 2} cy={box / 2} r={box / 2} fill="url(#starGlow)" />
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View style={starStyle}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { backgroundColor: color.fill2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
