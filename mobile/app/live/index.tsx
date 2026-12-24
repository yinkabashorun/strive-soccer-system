import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import Animated, { Easing, FadeInDown, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { LIVE_HEARTBEAT_MS, LIVE_REACT_MAX_PER_SEND, SUNDAY_LIVE_WORDS as W, othersFires, type SundayLiveView } from "@shared/sunday-live";
import { LIVE_QUESTION_WORDS as Q, type LiveQuestionView } from "@shared/live-questions";
import { refreshLiveQuestions, sayStillWatching, sendFires, useLiveQuestions, useLiveWatch, voteLiveQuestion } from "@/api/queries";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { REPLAY_WORDS } from "@shared/live-call";
import { Avatar, MyAvatar } from "@/Avatar";
import { Faces } from "@/LiveCallCard";
import { useBelowClock } from "@/Screen";
import { tick } from "@/feel";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color } from "@/theme";

// SUNDAY LIVE, WATCHED IN THE APP (109; Coach Yinka, Dec 22 2026: "YES live
// in app"). One screen, opened from the live call card:
//   - the call at the top, 16:9, playing the stream Coach Yinka and the guest
//     send from Zoom or StreamYard (a signed address the server hands only to
//     a member), with a red LIVE pill
//   - the faces of who is watching, friends first, "Diego, Kai and 38 others
//     are watching"
//   - ON THE CALL NOW: the question Coach Yinka just marked asked pops in for
//     a minute with the asker's photo and name
//   - a fire button: your own fires float up at once, everyone else's come
//     in with each read of the room (every 5 seconds)
//   - the questions, most wanted first, with "I want to know too"
// After the call the same screen plays the recording, and every asked
// question is a jump point. No open chat. Reduce Motion: nothing floats or
// slides. Every word is the server's (@shared/sunday-live).
// Past shows (110): opened as /live?call=<id> from the library, the same
// screen plays that show's published replay with its jump points, and no
// questions (they belong to this week's call).
export default function SundayLive() {
  const router = useRouter();
  const below = useBelowClock();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ call?: string }>();
  const past = typeof params.call === "string" && params.call ? params.call : null;
  const w = useLiveWatch(past);
  const v = w.data;
  const q = useLiveQuestions();
  const live = v?.mode === "live" || v?.mode === "waiting";

  // "still watching" every 30 seconds while the call is on
  useEffect(() => {
    if (!live) return;
    void sayStillWatching().catch(() => undefined);
    const id = setInterval(() => void sayStillWatching().catch(() => undefined), LIVE_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [live]);

  // The address is kept once per mode, so a fresh token every read never
  // restarts the video.
  const [src, setSrc] = useState<{ mode: string; url: string } | null>(null);
  useEffect(() => {
    if (v?.playbackUrl && (!src || src.mode !== v.mode)) setSrc({ mode: v.mode, url: v.playbackUrl });
    if (v && !v.playbackUrl && src) setSrc(null);
  }, [v, src]);
  const [videoError, setVideoError] = useState(false);
  const player = useVideoPlayer(src ? { uri: src.url } : null, (p) => {
    p.play();
  });
  useEffect(() => {
    setVideoError(false);
    const sub = player.addListener("statusChange", ({ status }) => setVideoError(status === "error"));
    return () => sub.remove();
  }, [player]);

  const fires = useFires(v ?? null);

  const jump = useCallback(
    (seconds: number) => {
      tick();
      player.currentTime = seconds;
      player.play();
    },
    [player]
  );

  const height = Math.round((width * 9) / 16);

  return (
    <View style={{ flex: 1, backgroundColor: color.black }}>
      <View style={below}>
        <View style={styles.top}>
          <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
            <Icon name="back" />
          </Press>
          <Eyebrow style={{ flex: 1 }}>{v?.eyebrow ?? W.name}</Eyebrow>
        </View>
        <View style={{ width, height, backgroundColor: color.fill }}>
          {src && !videoError ? (
            <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={v?.mode === "replay"} />
          ) : (
            <>
              {v?.photo ? <Image source={{ uri: v.photo }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={18} /> : null}
              <View style={[StyleSheet.absoluteFill, styles.still]}>
                <Body size={14.5} style={{ textAlign: "center" }}>
                  {videoError ? W.noVideo : v?.line ?? ""}
                </Body>
              </View>
            </>
          )}
          {v?.mode === "live" ? (
            <View style={styles.livePill} accessibilityLabel={W.live}>
              <Label size={12} style={{ color: "#fff", letterSpacing: 1.2 }}>
                {W.live}
              </Label>
            </View>
          ) : null}
          {v?.mode === "live" ? <FireLayer floats={fires.floats} onDone={fires.done} reduce={reduce} /> : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void Promise.all([w.refetch(), q.refetch()])} tintColor={color.bone} />}
      >
        {!v ? (
          w.isError || w.isPaused ? (
            <View style={{ padding: 16 }}>
              <Body dim>{past && w.error instanceof ApiError && w.error.status === 404 ? REPLAY_WORDS.gone : OFFLINE_MESSAGE}</Body>
              <Button quiet style={{ marginTop: 16 }} label="Try again" busy={w.isFetching} onPress={() => void w.refetch()} />
            </View>
          ) : (
            <Skeleton height={120} style={{ margin: 16, width: undefined }} />
          )
        ) : (
          <View style={{ paddingHorizontal: 16 }}>
            <Head size={24} style={{ marginTop: 14 }} numberOfLines={2}>
              {v.title}
            </Head>

            {v.watching ? (
              <View style={styles.watching} accessible accessibilityLabel={v.watching.line}>
                {v.watching.faces.length ? <Faces faces={v.watching.faces} size={28} /> : null}
                <Body dim size={13.5} style={{ flex: 1 }} numberOfLines={2}>
                  {v.watching.line}
                </Body>
              </View>
            ) : null}

            {v.onCall ? (
              <Animated.View key={v.onCall.id} entering={reduce ? undefined : FadeInDown.duration(380)} style={styles.onCall} accessible accessibilityLabel={`${W.onCallNow}. ${v.onCall.name}. ${v.onCall.body}`}>
                <Eyebrow>{v.onCall.label}</Eyebrow>
                <View style={styles.onCallRow}>
                  {v.onCall.mine ? <MyAvatar initials="" size={40} /> : <Avatar uri={v.onCall.photo} initials={initialsFrom(v.onCall.name)} size={40} />}
                  <View style={{ flex: 1 }}>
                    <Label size={13.5}>{v.onCall.mine ? Q.yours : v.onCall.name}</Label>
                    <Body size={16} style={{ marginTop: 2 }}>
                      {v.onCall.body}
                    </Body>
                  </View>
                </View>
              </Animated.View>
            ) : null}

            {v.mode === "live" ? (
              <Press onPress={fires.tap} style={styles.fireBtn} accessibilityRole="button" accessibilityLabel={W.fire}>
                <FireIcon size={22} />
                <Label size={14.5}>{W.fire}</Label>
              </Press>
            ) : null}

            {v.mode === "replay" && v.replayLink && !src ? (
              <Body dim size={14} style={{ marginTop: 12 }}>
                {v.line}
              </Body>
            ) : null}

            {v.jumps.length ? (
              <View style={{ marginTop: 20 }}>
                <Label dim size={13}>
                  {W.jumpTitle}
                </Label>
                {v.jumps.map((j) => (
                  <Press key={j.id} onPress={() => jump(j.seconds)} style={styles.jump} accessibilityRole="button" accessibilityLabel={`${j.label}, ${j.clock}`}>
                    <Icon name="play" size={14} fill={color.gold} />
                    <Label size={14.5} style={{ flex: 1 }}>
                      {j.label}
                    </Label>
                    <Label dim size={13}>
                      {j.clock}
                    </Label>
                  </Press>
                ))}
              </View>
            ) : null}

            {past ? null : <QuestionsBlock open={Boolean(q.data?.open)} rows={q.data?.questions ?? []} />}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function initialsFrom(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// The questions, most wanted first, with "I want to know too". Asking opens
// the questions screen, where the box rides on the keyboard.
function QuestionsBlock({ open, rows }: { open: boolean; rows: readonly LiveQuestionView[] }) {
  const router = useRouter();
  return (
    <View style={{ marginTop: 26 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Head size={20} style={{ flex: 1 }}>
          {W.questions}
        </Head>
        {open ? (
          <Press
            onPress={() => {
              tick();
              router.push("/live/questions");
            }}
            style={styles.askBtn}
            accessibilityRole="button"
            accessibilityLabel={Q.row}
          >
            <Label size={13.5}>{Q.row}</Label>
          </Press>
        ) : null}
      </View>
      {rows.length === 0 ? (
        <Body dim size={14} style={{ marginTop: 10 }}>
          {open ? Q.empty : Q.closed}
        </Body>
      ) : (
        <View style={{ marginTop: 10, gap: 8 }}>
          {rows.map((x) => (
            <View key={x.id} style={[styles.q, x.asked ? styles.qAsked : null]} accessible accessibilityLabel={`${x.mine ? Q.yours : x.name}. ${x.body}`}>
              {x.mine ? <MyAvatar initials={x.initials ?? ""} size={34} /> : <Avatar uri={x.photo ?? null} initials={x.initials ?? initialsFrom(x.name)} size={34} />}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Label size={13}>{x.mine ? Q.yours : x.name}</Label>
                  {x.asked ? (
                    <Label size={12} style={{ color: color.gold }}>
                      {Q.asked}
                    </Label>
                  ) : null}
                </View>
                <Body size={15} style={{ marginTop: 3 }}>
                  {x.body}
                </Body>
                {x.canVote && open ? (
                  <Press
                    onPress={() => {
                      tick();
                      void voteLiveQuestion(x.id, !x.voted)
                        .then(() => refreshLiveQuestions())
                        .catch(() => undefined);
                    }}
                    style={[styles.vote, x.voted ? styles.voteOn : null]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: x.voted }}
                    accessibilityLabel={x.voted ? Q.voted : Q.vote}
                  >
                    <Label size={12.5} style={x.voted ? { color: color.black } : undefined}>
                      {x.voted ? Q.voted : Q.vote}
                    </Label>
                  </Press>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ---- Fire ----------------------------------------------------------------

type Float = { id: number; x: number; delay: number };

// Your taps float at once and are sent together every 2 seconds; everyone
// else's come in from the count on each read of the room.
function useFires(v: SundayLiveView | null) {
  const [floats, setFloats] = useState<Float[]>([]);
  const next = useRef(1);
  const pending = useRef(0);
  const sentSinceRead = useRef(0);
  const lastTotal = useRef<number | null>(null);

  const add = useCallback((n: number) => {
    if (n <= 0) return;
    setFloats((f) => [
      ...f.slice(-30),
      ...Array.from({ length: n }, (_, i) => ({ id: next.current++, x: Math.random(), delay: i * 140 })),
    ]);
  }, []);

  const tap = useCallback(() => {
    tick();
    pending.current = Math.min(pending.current + 1, LIVE_REACT_MAX_PER_SEND * 5);
    add(1);
  }, [add]);

  useEffect(() => {
    const id = setInterval(() => {
      const n = Math.min(pending.current, LIVE_REACT_MAX_PER_SEND);
      if (n === 0) return;
      pending.current -= n;
      void sendFires(n)
        .then((r) => {
          if (r.ok) sentSinceRead.current += n;
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }, []);

  const total = v?.mode === "live" ? v.fires : null;
  useEffect(() => {
    if (total === null) return;
    add(othersFires(lastTotal.current, total, sentSinceRead.current));
    lastTotal.current = total;
    sentSinceRead.current = 0;
  }, [total, add]);

  const done = useCallback((id: number) => setFloats((f) => f.filter((x) => x.id !== id)), []);
  return { floats, tap, done };
}

function FireLayer({ floats, onDone, reduce }: { floats: Float[]; onDone: (id: number) => void; reduce: boolean }) {
  if (reduce) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {floats.map((f) => (
        <FloatFire key={f.id} float={f} onDone={onDone} />
      ))}
    </View>
  );
}

function FloatFire({ float, onDone }: { float: Float; onDone: (id: number) => void }) {
  const p = useSharedValue(0);
  useEffect(() => {
    const t = setTimeout(() => {
      p.value = withTiming(1, { duration: 1700, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) runOnJS(onDone)(float.id);
      });
    }, float.delay);
    return () => clearTimeout(t);
  }, [p, float, onDone]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : 1 - p.value,
    transform: [{ translateY: -160 * p.value }, { translateX: Math.sin(p.value * 6 + float.x * 6) * 10 }, { scale: 0.8 + 0.5 * p.value }],
  }));
  return (
    <Animated.View style={[styles.float, { right: 18 + float.x * 46 }, style]}>
      <FireIcon size={26} />
    </Animated.View>
  );
}

function FireIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 22c4.2 0 7-2.9 7-6.8 0-3.3-2-5.4-3.6-7.6-.6 1.6-1.6 2.6-2.6 2.9.3-2.9-.8-5.8-3.3-8.5.1 3.7-1.9 5.7-3.4 7.8C4.9 11.6 5 13.2 5 15.2 5 19.1 7.8 22 12 22z" fill={color.gold} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, height: 48 },
  back: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  still: { alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.45)" },
  livePill: { position: "absolute", top: 10, left: 10, backgroundColor: "#E5322D", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
  watching: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  onCall: { marginTop: 16, padding: 14, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.gold },
  onCallRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 8 },
  fireBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, marginTop: 16, borderRadius: 24, borderWidth: 1, borderColor: color.line },
  jump: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  askBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: "center", borderWidth: 1, borderColor: color.line },
  q: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  qAsked: { borderColor: color.gold },
  vote: { alignSelf: "flex-start", minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 22, justifyContent: "center", borderWidth: 1, borderColor: color.line },
  voteOn: { backgroundColor: color.gold, borderColor: color.gold },
  float: { position: "absolute", bottom: 10 },
});
