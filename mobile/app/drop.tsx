import { useEffect, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMe, useWeek } from "@/api/queries";
import { markWeekSeen } from "@/prefs";
import { feel, tick } from "@/feel";
import { dropStartLabel } from "@shared/session-flow";
import { DROP_CARD, dropCardDelay, dropCardLands, dropLineParts, dropRise } from "@/film-motion";
import { Shade } from "@/Shade";
import { Body, Button, Eyebrow, Head, Icon, Press, Label } from "@/ui";
import { color, font, radius } from "@/theme";

// The drop (experience.md, moment 4): "Your week is here." and the week's
// sessions landing one after another. Once per new week, the first time it
// is opened and before anything in it is done; then Home.
//
// The film's drop (film.src.js, "4. the drop"): the cards rise 40 points
// from 96%, a little past home and back, 130 ms apart; session 1 carries a
// bone outline and a play button, and the week's focus is in gold. Each
// card lands with the lightest tick, the first with a light tap. Session 1
// is a button too: one tap from the card to the session.
export default function Drop() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const me = useMe();
  const w = useWeek().data;
  const pid = me.data?.player?.id;

  useEffect(() => {
    if (pid && w) void markWeekSeen(pid, w.week);
  }, [pid, w]);

  const plan = w?.sessions.filter((s) => !s.extra) ?? [];
  const count = plan.length;
  // felt as they land: a light tap on the first card, a tick on each after
  useEffect(() => {
    if (!count) return;
    if (reduce) {
      const id = setTimeout(() => feel("drill"), 300);
      return () => clearTimeout(id);
    }
    const timers = Array.from({ length: count }, (_, i) => setTimeout(() => (i === 0 ? feel("drill") : tick()), dropCardLands(i)));
    return () => timers.forEach(clearTimeout);
  }, [count, reduce]);

  // the one button starts the week: its first session, one tap from here
  const first = plan[0] ?? null;
  const start = () => (first ? router.replace(`/session/${first.n}`) : router.back());
  const line = w ? dropLineParts(w.dropLine) : null;
  return (
    <View style={[styles.fill, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 }]}>
      <Animated.View entering={FadeIn.duration(400)}>
        <Eyebrow>{w ? `Week ${w.week}${w.range ? ` · ${w.range}` : ""}` : ""}</Eyebrow>
        <Head size={52} style={{ marginTop: 10 }}>
          Your week is here.
        </Head>
        {line ? (
          <Text style={styles.line}>
            {line.plain}
            {line.gold ? <Text style={{ color: color.gold, fontFamily: font.label }}>{line.gold}</Text> : null}
          </Text>
        ) : null}
        {w?.lastWeekLine ? (
          <Body size={13.5} dim style={{ marginTop: 8 }}>
            {w.lastWeekLine}
          </Body>
        ) : null}
      </Animated.View>
      {/* the cards keep the film's size; a six-session week scrolls under a soft fall above the button */}
      <View style={{ flex: 1, marginTop: 20, marginHorizontal: -20 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.cards} showsVerticalScrollIndicator={false}>
        {plan.map((s, i) => {
          const now = i === 0;
          const inside = (
            <>
              {s.image ? <Image source={{ uri: s.image }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} contentFit="cover" /> : null}
              <View style={styles.words}>
                <Head size={26}>{`Session ${i + 1}`}</Head>
                <Body size={13} style={{ color: "rgba(244,241,234,0.8)" }}>
                  {`${now ? "Today · " : ""}${s.total} drills · ${s.minutesTotal} min`}
                </Body>
              </View>
              <View style={styles.side}>
                {now ? (
                  <View style={styles.play}>
                    <Icon name="play" size={18} stroke={color.black} />
                  </View>
                ) : null}
              </View>
              {/* session 1, the one the button starts: a bone outline drawn over the photo */}
              {now ? <View pointerEvents="none" style={styles.now} /> : null}
            </>
          );
          return (
            <Rise key={s.n} i={i}>
              {now && first ? (
                <Press style={styles.card} onPress={start} accessibilityLabel={`Start session 1. ${s.total} drills, ${s.minutesTotal} minutes.`}>
                  {inside}
                </Press>
              ) : (
                <View style={styles.card} accessible accessibilityLabel={`Session ${i + 1}. ${s.total} drills, ${s.minutesTotal} minutes.`}>
                  {inside}
                </View>
              )}
            </Rise>
          );
        })}
      </ScrollView>
      <View pointerEvents="none" style={styles.fall}>
        <Shade id="dropFall" stops={FALL} />
      </View>
      </View>
      <Animated.View entering={FadeIn.delay(dropCardDelay(count) + 120).duration(300)}>
        <Button label={dropStartLabel(first)} onPress={start} />
        {first ? (
          <Press onPress={() => router.back()} accessibilityLabel="Not now" style={styles.later}>
            <Label size={14} dim>
              Not now
            </Label>
          </Press>
        ) : null}
      </Animated.View>
    </View>
  );
}

// One card rising into place (film-motion.ts dropRise). With Reduce Motion
// the cards are simply there.
function Rise({ i, children }: { i: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const k = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) k.value = withDelay(dropCardDelay(i), withTiming(1, { duration: DROP_CARD.rise, easing: Easing.linear }));
  }, [i, reduce, k]);
  const a = useAnimatedStyle(() => {
    const r = dropRise(k.value);
    return { opacity: r.opacity, transform: [{ translateY: r.translateY }, { scale: r.scale }] };
  });
  return <Animated.View style={a}>{children}</Animated.View>;
}

const FALL: [number, number][] = [
  [0, 0],
  [1, 1],
];

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black, paddingHorizontal: 20 },
  // a little room on top: a card's overshoot is never clipped by the scroll's edge
  cards: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 26, gap: 10 },
  fall: { position: "absolute", left: 0, right: 0, bottom: 0, height: 26 },
  line: { fontFamily: font.body, fontSize: 16, lineHeight: 22, color: color.dim, marginTop: 12 },
  later: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
  card: { height: 108, borderRadius: radius.tile, overflow: "hidden", backgroundColor: "#060606", flexDirection: "row" },
  words: { flex: 1, paddingVertical: 16, paddingHorizontal: 18, justifyContent: "space-between" },
  side: { width: 86, alignItems: "center", justifyContent: "center" },
  play: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.bone, alignItems: "center", justifyContent: "center", paddingLeft: 2 },
  now: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.tile, borderWidth: 2.5, borderColor: color.bone },
});
