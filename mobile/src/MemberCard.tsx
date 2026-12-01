import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Pattern, Rect, Stop, Text as SvgText } from "react-native-svg";
import { color, font, metal } from "./theme";
import { Head } from "./ui";

// The member card (the door and the top of You): the Strive Soccer wordmark,
// their name, member since and the tier. Earned by joining, nothing to pass,
// no member number (experience.md). "Elite" and the tier are in the metal:
// membership is the one thing every member has earned. The photo and the
// @username sit on it once the profile step (migration 081) is live.
//
// THE LIGHT: one soft band of light crosses the card. At the door (`rise`)
// it follows the card rising. On the You tab (`sweep`) it crosses once each
// time the tab comes into view, the way the card catches the light in the
// video. Never with Reduce Motion.
export function MemberCard({
  name,
  since,
  tier,
  photo,
  username,
  rise = false,
  sweep = false,
}: {
  name: string;
  since: string | null;
  tier: string;
  photo?: { uri: string; headers?: Record<string, string> } | null;
  username?: string | null;
  rise?: boolean;
  sweep?: boolean;
}) {
  const reduce = useReducedMotion();
  const up = useSharedValue(rise ? 0 : 1);
  const sheen = useSharedValue(rise ? -1 : 2);
  useEffect(() => {
    if (!rise) return;
    if (reduce) {
      up.value = withTiming(1, { duration: 300 });
      return;
    }
    // flat, with the film's overshoot: a touch past home, then it settles
    up.value = withDelay(500, withTiming(1, { duration: 900, easing: Easing.out(Easing.back(1.2)) }));
    sheen.value = withDelay(1400, withTiming(2, { duration: 1100, easing: Easing.inOut(Easing.quad) }));
  }, [rise, reduce, up, sheen]);
  useFocusEffect(
    useCallback(() => {
      if (!sweep || reduce) return;
      sheen.value = -1;
      sheen.value = withDelay(350, withTiming(2, { duration: 1100, easing: Easing.inOut(Easing.quad) }));
    }, [sweep, reduce, sheen])
  );

  // The rise is flat: up 60 points and from 96% to full size, fading in.
  // It used to tilt in 3D (a perspective and a turn about its top edge),
  // over a black shadow on a black screen. Filmed in the simulator (Nov 24
  // 2026), everything above the card (the mark, the gold line, "You're
  // in.") went blank on the display the frame the card appeared and never
  // came back. A tilt of 14 degrees is not worth the headline.
  const cardStyle = useAnimatedStyle(() => ({
    opacity: up.value,
    // (an overshoot past 1 only lifts it a couple of points, never fades it)
    transform: reduce ? [] : [{ translateY: (1 - up.value) * 60 }, { scale: 0.96 + 0.04 * up.value }],
  }));
  const sheenStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sheen.value * 320 }, { rotate: "18deg" }] }));

  return (
    <Animated.View
      style={[styles.card, cardStyle]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Strive Soccer member card. ${name}. ${since ?? ""}. ${tier}.`}
    >
      <CardFace />
      <View style={styles.top}>
        <Svg width={206} height={30}>
          <Defs>
            <LinearGradient id="cardMetal" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={metal.from} />
              <Stop offset="0.5" stopColor={metal.mid} />
              <Stop offset="1" stopColor={metal.to} />
            </LinearGradient>
          </Defs>
          <SvgText x={0} y={24} fontFamily={font.head} fontSize={22} letterSpacing={1.3} fill={color.bone}>
            STRIVE
          </SvgText>
          <SvgText x={86} y={24} fontFamily={font.head} fontSize={22} letterSpacing={1.3} fill="url(#cardMetal)">
            SOCCER
          </SvgText>
        </Svg>
        {photo ? (
          <Image source={photo} style={styles.photo} contentFit="cover" transition={200} cachePolicy="disk" />
        ) : (
          <Image source={require("../assets/splash.png")} style={styles.mark} contentFit="contain" />
        )}
      </View>
      <View style={styles.bottom}>
        <View style={{ flex: 1 }}>
          <Head size={19} style={{ letterSpacing: 1.3 }}>
            {name}
          </Head>
          {username ? <Head size={13} style={{ color: color.dim, marginTop: 2, textTransform: "none" }}>@{username}</Head> : null}
          {since ? <Head size={11} style={{ color: color.dim, letterSpacing: 2, marginTop: 6, fontFamily: font.label }}>{since}</Head> : null}
        </View>
        <Svg width={90} height={20}>
          <Defs>
            <LinearGradient id="tierMetal" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={metal.from} />
              <Stop offset="0.5" stopColor={metal.mid} />
              <Stop offset="1" stopColor={metal.to} />
            </LinearGradient>
          </Defs>
          <SvgText x={90} y={16} textAnchor="end" fontFamily={font.head} fontSize={14} letterSpacing={2.8} fill="url(#tierMetal)">
            {tier.toUpperCase()}
          </SvgText>
        </Svg>
      </View>
      {(rise || sweep) && !reduce ? (
        <Animated.View pointerEvents="none" style={[styles.sheen, sheenStyle]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="cardSheen" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={SHEEN} stopOpacity={0} />
                <Stop offset="0.5" stopColor={SHEEN} stopOpacity={0.16} />
                <Stop offset="1" stopColor={SHEEN} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#cardSheen)" />
          </Svg>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

// The light that crosses the card: warm, the gold's own white.
const SHEEN = "rgb(255,240,200)";

// The card's face, from the film: a dark gradient falling at 150 degrees
// (lit at the top left) and fine diagonal lines, like brushed metal.
// Drawn, so nothing here is a shadow or a tilt.
function CardFace() {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="cardFace" x1="0.25" y1="0" x2="0.75" y2="1">
          <Stop offset="0" stopColor="#1d1d1d" />
          <Stop offset="0.55" stopColor="#0c0c0c" />
          <Stop offset="1" stopColor="#050505" />
        </LinearGradient>
        <Pattern id="cardLines" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
          <Rect x="0" y="0" width={2} height={9} fill="#ffffff" fillOpacity={0.018} />
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#cardFace)" />
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#cardLines)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 204,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#0c0c0c",
    borderWidth: 1,
    borderColor: "rgba(200,168,88,0.32)",
    padding: 22,
    justifyContent: "space-between",
  },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  mark: { width: 38, height: 38, opacity: 0.9 },
  photo: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: "rgba(200,168,88,0.5)" },
  bottom: { flexDirection: "row", alignItems: "flex-end" },
  sheen: { position: "absolute", top: -80, bottom: -80, left: -120, width: 90 },
});
