import { useEffect } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { photoTileSize, segments, tileLook } from "./film-motion";
import { Shade } from "./Shade";
import { Body, Head, Icon, Press } from "./ui";
import { color, radius } from "./theme";

// The quiz's picture question as the film draws it (film.src.js, "2. quiz"):
// photo tiles two across, each with its answer in the headline face and one
// line under it. The tap is the answer: the picked tile gets a bone edge
// and its tick springs in; the others step back, dimmed and a touch
// smaller. With Reduce Motion the change is a plain fade.
export type PhotoChoice = { id: string; label: string; line?: string; image: string };

export function PhotoTiles({ choices, picked, onPick, gutter = 24 }: { choices: PhotoChoice[]; picked: string | null | undefined; onPick: (id: string) => void; gutter?: number }) {
  const { width } = useWindowDimensions();
  const size = photoTileSize(width, gutter, 10, choices.length);
  const anyOn = choices.some((c) => c.id === picked);
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {choices.map((c) => (
        <PhotoTile key={c.id} choice={c} on={c.id === picked} anyOn={anyOn} width={size.width} height={size.height} onPress={() => onPick(c.id)} />
      ))}
    </View>
  );
}

function PhotoTile({ choice, on, anyOn, width, height, onPress }: { choice: PhotoChoice; on: boolean; anyOn: boolean; width: number; height: number; onPress: () => void }) {
  const reduce = useReducedMotion();
  const look = tileLook(on, anyOn);
  const o = useSharedValue(look.opacity);
  const s = useSharedValue(look.scale);
  const t = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const ease = { duration: reduce ? 150 : 300, easing: Easing.out(Easing.cubic) };
    o.value = withTiming(look.opacity, ease);
    s.value = reduce ? look.scale : withTiming(look.scale, ease);
    t.value = on ? (reduce ? withTiming(1, { duration: 150 }) : withSpring(1, { damping: 9, stiffness: 260, mass: 0.7 })) : withTiming(0, { duration: 150 });
  }, [on, look.opacity, look.scale, reduce, o, s, t]);
  const tileStyle = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  const tickStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 2), transform: [{ scale: t.value }] }));
  return (
    <Animated.View style={[{ width, height }, tileStyle]}>
      <Press
        onPress={onPress}
        style={styles.tile}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={choice.label}
        accessibilityHint={choice.line}
      >
        <Image source={{ uri: choice.image }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} contentFit="cover" transition={150} />
        {/* a fall under the words, so they read on any photo */}
        <Shade id={`tile-${choice.id}`} stops={TILE_SHADE} />
        <View style={styles.words}>
          <Head size={22}>{choice.label}</Head>
          {choice.line ? (
            <Body size={12.5} style={styles.line}>
              {choice.line}
            </Body>
          ) : null}
        </View>
        <Animated.View style={[styles.tick, tickStyle]}>
          <Icon name="check" size={16} stroke={color.black} />
        </Animated.View>
        {/* the bone edge of the one picked, drawn over the photo */}
        {on ? <View pointerEvents="none" style={styles.edge} /> : null}
      </Press>
    </Animated.View>
  );
}

// The quiz's progress in segments, one per question. The one on screen
// fills as the question opens; the ones before stay filled.
export function QuizSegments({ index, total }: { index: number; total: number }) {
  return (
    <View style={styles.segs}>
      {segments(index, total).map((st, i) => (
        <Segment key={i} state={st} />
      ))}
    </View>
  );
}

function Segment({ state }: { state: "done" | "now" | "next" }) {
  const reduce = useReducedMotion();
  const fill = useSharedValue(state === "done" || (state === "now" && reduce) ? 1 : 0);
  useEffect(() => {
    if (state === "now" && !reduce) fill.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
    else fill.value = state === "next" ? 0 : 1;
  }, [state, reduce, fill]);
  const a = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={styles.seg}>
      <Animated.View style={[styles.segFill, a]} />
    </View>
  );
}

const TILE_SHADE: [number, number][] = [
  [0.45, 0],
  [1, 0.8],
];

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { flex: 1, borderRadius: radius.tile, overflow: "hidden", backgroundColor: color.fill2 },
  words: { position: "absolute", left: 14, right: 12, bottom: 14 },
  line: { color: "rgba(242,239,232,0.82)", marginTop: 4, lineHeight: 17 },
  tick: { position: "absolute", right: 12, top: 12, width: 30, height: 30, borderRadius: 15, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
  edge: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.tile, borderWidth: 2.5, borderColor: color.bone },
  segs: { flex: 1, flexDirection: "row", gap: 4, marginRight: 10 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.fill2, overflow: "hidden" },
  segFill: { height: 4, backgroundColor: color.bone },
});
