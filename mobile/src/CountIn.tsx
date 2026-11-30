import { useEffect } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import Animated, { Easing, FadeIn, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CARD_FROM, COUNT_BEATS, COUNT_DIM, countInRing, numberLook } from "./session-moment";
import { Body, Eyebrow, Head, Ring } from "./ui";
import { color } from "./theme";

// The count-in (film.src.js scene 6): the session's photo grows out of the
// shape of its card on Home to the whole screen and dims, the session's
// name and numbers rise in over it, then 3, 2, 1 in a gold ring that fills
// a third with each number and closes as the session starts. A tap anywhere
// starts at once.
//
// Reduce Motion: the photo is already full screen and dimmed, the words and
// the numbers only fade, nothing grows or travels.
export type CountState = "intro" | 3 | 2 | 1 | "go";

export function CountIn({
  state,
  image,
  eyebrow,
  headline,
  line,
  onSkip,
}: {
  state: CountState;
  image: string | null;
  eyebrow: string;
  headline: string;
  line: string;
  onSkip: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { width: W, height: H } = useWindowDimensions();
  const grow = useSharedValue(reduce ? 1 : 0);
  const words = useSharedValue(reduce ? 1 : 0);
  // a slow settle of the photo under the count, so the screen is never
  // dead still while the player grabs the ball
  const drift = useSharedValue(reduce ? 1 : 0);
  const ringOn = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;
    const ease = Easing.out(Easing.cubic);
    grow.value = withTiming(1, { duration: COUNT_BEATS.grow, easing: ease });
    words.value = withDelay(COUNT_BEATS.words, withTiming(1, { duration: COUNT_BEATS.wordsFor, easing: ease }));
    drift.value = withTiming(1, { duration: COUNT_BEATS.first + 3 * COUNT_BEATS.step, easing: Easing.out(Easing.quad) });
    ringOn.value = withDelay(COUNT_BEATS.ring, withTiming(1, { duration: 300 }));
    // once, when the count-in opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const top = insets.top + CARD_FROM.top;
  const bottom = Math.max(0, H - top - CARD_FROM.height);
  const photo = useAnimatedStyle(() => {
    const g = grow.value;
    return {
      left: CARD_FROM.side * (1 - g),
      right: CARD_FROM.side * (1 - g),
      top: top * (1 - g),
      bottom: bottom * (1 - g),
      borderRadius: CARD_FROM.radius * (1 - g),
    };
  });
  const settle = useAnimatedStyle(() => ({ transform: [{ scale: 1.06 - 0.06 * drift.value }] }));
  const dim = useAnimatedStyle(() => ({ opacity: COUNT_DIM * grow.value }));
  const rise = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: (1 - words.value) * 16 }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: ringOn.value }));

  const ring = 200;
  const centre = H * 0.51;
  const number = typeof state === "number" ? state : null;
  const said = number ? String(number) : `${eyebrow}. ${headline}. ${line}`;
  return (
    <Pressable style={styles.fill} onPress={onSkip} accessibilityRole="button" accessibilityLabel={`${said} Tap to start now`}>
      <Animated.View style={[styles.photo, { backgroundColor: color.fill }, photo]}>
        {image ? (
          <Animated.View style={[StyleSheet.absoluteFill, settle]}>
            <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: "30%", left: "50%" }} />
          </Animated.View>
        ) : null}
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.black }, reduce ? { opacity: COUNT_DIM } : dim]} />
      </Animated.View>

      <Animated.View
        entering={reduce ? FadeIn.duration(300) : undefined}
        style={[styles.words, { top: insets.top + 76 }, reduce ? null : rise]}
      >
        <Eyebrow>{eyebrow}</Eyebrow>
        <Head size={44} style={{ marginTop: 10 }} numberOfLines={3}>
          {headline}
        </Head>
        <Body dim size={15} style={{ marginTop: 10 }}>
          {line}
        </Body>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.ring, { top: centre - ring / 2, left: (W - ring) / 2, width: ring, height: ring }, ringStyle]}>
        <Ring size={ring} stroke={8} value={countInRing(state)} track="rgba(255,255,255,0.12)" duration={COUNT_BEATS.number}>
          {number ? <CountNumber key={number} n={number} reduce={reduce} /> : null}
        </Ring>
      </Animated.View>

      <Body dim size={13} style={{ position: "absolute", bottom: insets.bottom + 30, alignSelf: "center" }}>
        Tap to start now
      </Body>
    </Pressable>
  );
}

// One number: it lands big and settles as it fades (the film's 1.35 to 0.9).
function CountNumber({ n, reduce }: { n: number; reduce: boolean }) {
  const k = useSharedValue(0);
  useEffect(() => {
    // with Reduce Motion the number still fades in and out (no scale), so
    // the fade must run: Reanimated would otherwise jump it to the end,
    // where it is invisible
    k.value = withTiming(1, { duration: COUNT_BEATS.number, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
  }, [k]);
  const style = useAnimatedStyle(() => {
    const l = numberLook(k.value);
    return reduce ? { opacity: l.opacity } : { opacity: l.opacity, transform: [{ scale: l.scale }] };
  });
  return (
    <Animated.View style={style}>
      <Head size={150}>{String(n)}</Head>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  photo: { position: "absolute", overflow: "hidden" },
  words: { position: "absolute", left: 20, right: 20 },
  ring: { position: "absolute" },
});
