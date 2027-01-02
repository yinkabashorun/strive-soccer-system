import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import Animated, { FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import {
  STORY_LOADING,
  STORY_PICK,
  STORY_SPOTS,
  STORY_START,
  loadingAt,
  loadingPlan,
  storyClip,
  storyStill,
  storyTile,
  storyTileStill,
  type StorySpot,
  type storySpots,
} from "@shared/pro-story";
import { MEDIA_BASE } from "@/config";
import { feel, tick } from "@/feel";
import { guestVideoBox, pickTileSize } from "@/layout-rules";
import { usePrefs } from "@/prefs";
import { Shade } from "@/Shade";
import { Body, Button, Disc, Head, Icon, Label, Press } from "@/ui";
import { color } from "@/theme";

// PICK, THEN THE WEEK LOADS (Coach Yinka, Jan 2 2027: "a bunch of different
// things that they can choose from. And then at the end, just show like
// loading your week ... Very simple", then "yes build that into the app").
// The website's sign-up in the iPhone app: the same six boxes, the same
// clips and the same words (lib/elite/pro-story.ts). app/offer.tsx puts
// them in order.

// One of our own short clips, silent and on a loop. The still is under it
// until the first frame is drawn, and stays when the player switched
// autoplay off.
function Clip({ clip, still, style }: { clip: string; still: string; style: { width: number; height: number } }) {
  const [prefs] = usePrefs();
  const auto = prefs.autoplay;
  const [drawn, setDrawn] = useState(false);
  const player = useVideoPlayer({ uri: `${MEDIA_BASE}${clip}`, useCaching: true }, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    if (auto) p.play();
  });
  return (
    <View style={[style, { overflow: "hidden" }]} pointerEvents="none">
      {auto ? <VideoView player={player} style={style} contentFit="cover" nativeControls={false} onFirstFrameRender={() => setDrawn(true)} /> : null}
      {drawn && auto ? null : <Image source={{ uri: `${MEDIA_BASE}${still}` }} style={StyleSheet.absoluteFill} contentFit="cover" />}
    </View>
  );
}

export function PickWork({ picked, onToggle, onDone, bottom }: { picked: StorySpot[]; onToggle: (id: StorySpot) => void; onDone: () => void; bottom: number }) {
  const { width, height } = useWindowDimensions();
  const size = pickTileSize(width, height);
  const reduce = useReducedMotion();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ marginHorizontal: 20, marginTop: 4 }}>
        <Head size={32}>{STORY_START.title}</Head>
        <Body dim style={{ marginTop: 8 }}>
          {STORY_PICK.line}
        </Body>
      </View>
      <View style={styles.grid}>
        {STORY_SPOTS.map((s, i) => {
          const on = picked.includes(s.id);
          return (
            <Animated.View key={s.id} entering={reduce ? FadeIn.duration(150) : FadeInDown.delay(i * 50).duration(350)}>
              <Press
                onPress={() => {
                  tick();
                  onToggle(s.id);
                }}
                accessibilityLabel={s.tile}
                accessibilityState={{ selected: on }}
                style={[styles.tile, { width: size.width }, on ? styles.tileOn : null]}
              >
                <View style={{ opacity: on || !picked.length ? 1 : 0.6 }}>
                  <Clip clip={storyTile(s.id)} still={storyTileStill(s.id)} style={{ width: size.width - 6, height: size.height }} />
                </View>
                <View style={styles.name}>
                  <Label size={14} style={{ color: on ? color.black : color.bone }}>
                    {s.tile}
                  </Label>
                </View>
                {on ? (
                  <Animated.View entering={reduce ? FadeIn.duration(120) : ZoomIn.duration(200)} style={styles.corner}>
                    <Disc size={28} earned>
                      <Icon name="check" size={14} stroke={color.black} />
                    </Disc>
                  </Animated.View>
                ) : null}
              </Press>
            </Animated.View>
          );
        })}
      </View>
      <View style={{ paddingHorizontal: 20, paddingBottom: bottom + 12 }}>
        <Button label={picked.length ? STORY_PICK.button : STORY_PICK.none} disabled={!picked.length} onPress={onDone} />
      </View>
    </View>
  );
}

// The first thing they picked, filling the screen: dark while the week
// loads, lighter as it comes together.
export function PickBackdrop({ spot, lit }: { spot: StorySpot; lit: boolean }) {
  const { width, height } = useWindowDimensions();
  const dark = useSharedValue(0.72);
  useEffect(() => {
    dark.value = withTiming(lit ? 0.1 : 0.68, { duration: 500 });
  }, [lit, dark]);
  const veil = useAnimatedStyle(() => ({ opacity: dark.value }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.backdrop}>
        {/* a new pick is a new clip: it cuts in over the last one */}
        <Animated.View key={spot} entering={FadeIn.duration(220)}>
          <Clip clip={storyClip(spot)} still={storyStill(spot)} style={{ width, height: height - BACKDROP_ROOM }} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.black }, veil]} />
        <Shade id="pick-fall" stops={FALL} />
      </View>
    </View>
  );
}

// THE LAST SCREEN'S BACKGROUND: the Sunday guest talking to them (Coach
// Yinka, Jan 2 2027), silent until they tap the button ("Hear Tom"), and only while what
// he says is still true (pro-story.ts guestVideoNow). `room`: how tall the
// words and buttons under it are, so the face always stays above them.
export function GuestBackdrop({ video, room, top }: { video: { clip: string; still: string; sound: string | null }; room: number; top: number }) {
  const { width, height } = useWindowDimensions();
  const [drawn, setDrawn] = useState(false);
  const [loud, setLoud] = useState(false);
  const player = useVideoPlayer({ uri: `${MEDIA_BASE}${video.clip}`, useCaching: true }, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.play();
  });
  const box = guestVideoBox(width, height, room);
  const hear = () => {
    tick();
    if (!loud) player.currentTime = 0;
    player.audioMixingMode = loud ? "mixWithOthers" : "doNotMix";
    player.muted = loud;
    player.play();
    setLoud(!loud);
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: box.frame, overflow: "hidden" }} pointerEvents="none">
        <View style={{ width, height: box.height, marginTop: -box.up }}>
          <VideoView player={player} style={{ width, height: box.height }} contentFit="cover" nativeControls={false} onFirstFrameRender={() => setDrawn(true)} />
          {drawn ? null : <Image source={{ uri: `${MEDIA_BASE}${video.still}` }} style={StyleSheet.absoluteFill} contentFit="cover" />}
        </View>
        <Shade id="guest-fall" stops={GUEST_FALL} />
      </View>
      {video.sound ? (
        <Press onPress={hear} style={[styles.hear, { top }]} accessibilityLabel={loud ? "Turn the sound off" : video.sound}>
          <View style={styles.hearPill}>
            <Icon name={loud ? "sound" : "mute"} size={15} stroke={color.black} />
            {loud ? null : (
              <Label size={13} style={{ color: color.black }}>
                {video.sound}
              </Label>
            )}
          </View>
        </Press>
      ) : null}
    </View>
  );
}

// "Loading your week" (pro-story.ts loadingPlan, the website's own): the
// number climbs in surges, each pick is found with how many filmed drills
// the bank has for it and a light tap, and the screen cuts to it. It is the
// plan being put together from what they picked; the week itself is built
// once the free days have started.
export function WeekLoading({ picks, onPick, onDone, bottom }: { picks: ReturnType<typeof storySpots>; onPick: (i: number) => void; onDone: () => void; bottom: number }) {
  const [plan] = useState(() => loadingPlan(picks));
  const [ms, setMs] = useState(0);
  const calls = useRef({ onPick, onDone });
  calls.current = { onPick, onDone };
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setMs(Date.now() - t0), 50);
    return () => clearInterval(id);
  }, []);
  const at = loadingAt(plan, ms);
  const ready = at.pct === 100;
  useEffect(() => calls.current.onPick(at.pick), [at.pick]);
  useEffect(() => {
    if (at.found > 0) feel("drill");
  }, [at.found]);
  useEffect(() => {
    if (ready) feel("session");
  }, [ready]);
  useEffect(() => {
    if (at.over) calls.current.onDone();
  }, [at.over]);
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 20, paddingBottom: bottom + 24 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <Head size={28}>{STORY_LOADING.title}</Head>
        <Head size={28} style={{ fontVariant: ["tabular-nums"], color: ready ? color.gold : color.bone }}>
          {`${at.pct}%`}
        </Head>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${at.pct}%` }]} />
      </View>
      <Body dim size={14.5} style={{ marginTop: 10 }}>
        {ready ? STORY_LOADING.last : at.line}
      </Body>
      <View style={styles.lines}>
        {picks.map((p, i) => {
          const on = i < at.found;
          return (
            <View key={p.id} style={styles.line}>
              <Disc size={24} earned={on}>
                {on ? <Icon name="check" size={12} stroke={color.black} /> : null}
              </Disc>
              <Label size={14} dim={!on} numberOfLines={1} style={{ flex: 1 }}>
                {p.tile}
              </Label>
              {on && p.drills > 0 ? (
                <Animated.View entering={FadeIn.duration(200)}>
                  <Label size={12} style={{ color: color.gold }}>{`${p.drills} drills`}</Label>
                </Animated.View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

// what the clip leaves black at the bottom, for the words
const BACKDROP_ROOM = 170;

const FALL: [number, number][] = [
  [0, 0.55],
  [0.2, 0],
  [0.62, 0.1],
  [0.92, 1],
  [1, 1],
];

const GUEST_FALL: [number, number][] = [
  [0, 0.4],
  [0.16, 0],
  [0.72, 0],
  [0.96, 1],
  [1, 1],
];

const styles = StyleSheet.create({
  hear: { position: "absolute", right: 14, minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  hearPill: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, borderRadius: 16, paddingHorizontal: 12, backgroundColor: color.bone },
  grid: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 16, alignContent: "center", justifyContent: "center" },
  tile: { borderRadius: 18, overflow: "hidden", backgroundColor: color.fill2, borderWidth: 3, borderColor: color.fill2 },
  tileOn: { borderColor: color.gold, backgroundColor: color.gold },
  name: { height: 36, alignItems: "center", justifyContent: "center" },
  corner: { position: "absolute", top: 6, right: 6 },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: BACKDROP_ROOM, overflow: "hidden" },
  track: { height: 8, borderRadius: 4, marginTop: 12, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.gold },
  lines: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, marginTop: 18 },
  line: { width: "50%", flexDirection: "row", alignItems: "center", gap: 7, paddingRight: 12 },
});
