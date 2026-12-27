import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { parseReps } from "@shared/set-timer";
import { newClock, resetDrill, secondsOn, showDrill } from "@shared/drill-clock";
import { cappedSeconds, creditedMinutes } from "@shared/time-trained";
import { TEAM_DRILLS_WORDS, finishLine } from "@shared/team-drills";
import { useTeamDrills } from "@/api/team-drills";
import { doneTeamDrill, useTeamTicks } from "@/team-outbox";
import { useClock } from "@/clock";
import { DrillVideo } from "@/DrillVideo";
import { SetTimer } from "@/SetTimer";
import { Shade } from "@/Shade";
import { repsTiles } from "@/drill-view";
import { feel, sfx } from "@/feel";
import { usePrefs } from "@/prefs";
import { Body, Button, Disc, Eyebrow, Head, Icon, Label, Press, Ring } from "@/ui";
import { color } from "@/theme";

// THE COACH'S DRILLS (117): the drills a team's coach picked this week, one
// at a time, the way a session runs: the clip looping on mute, the coach's
// sets (the set timer when the words can be timed), and Done. The time a
// drill really took is measured by the drill clock (the session's own rule
// and cap) and saved with the Done, kept on this phone until the server has
// it (src/team-outbox.ts). Finishing every drill puts the real minutes on
// the player's week once; with a training clock running, the clock counts
// that time instead and the screen says so. The screen stays awake.
export default function TeamDrills() {
  useKeepAwake();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [prefs] = usePrefs();
  const q = useTeamDrills();
  const ticks = useTeamTicks();
  const trainingClock = useClock();
  const clockOn = Boolean(trainingClock && !trainingClock.finish);
  const card = q.data;
  const sent = useMemo(() => new Set(ticks.map((t) => t.id)), [ticks]);
  const drills = useMemo(() => (card?.drills ?? []).map((d) => (sent.has(d.id) ? { ...d, done: true } : d)), [card, sent]);
  const [index, setIndex] = useState<number | null>(null);
  const [finish, setFinish] = useState<number | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const clock = useRef(newClock());
  const here = useRef(new Map<string, number>());

  // start on the first drill not done yet
  useEffect(() => {
    if (index === null && drills.length) {
      const first = drills.findIndex((d) => !d.done);
      setIndex(first === -1 ? 0 : first);
    }
  }, [drills, index]);

  const drill = index !== null ? drills[index] : undefined;
  const onScreen = finish === null && drill ? drill.id : null;
  useEffect(() => {
    clock.current = showDrill(clock.current, onScreen, Date.now());
  }, [onScreen]);
  const reps = drill?.reps ?? null;
  const plan = useMemo(() => (reps ? parseReps(reps) : null), [reps]);

  if (!card || !drills.length) {
    return (
      <View style={[styles.fill, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
        <Body dim style={{ textAlign: "center" }}>
          {q.isLoading ? " " : TEAM_DRILLS_WORDS.gone}
        </Body>
        <Button style={{ marginTop: 18, alignSelf: "stretch" }} label={TEAM_DRILLS_WORDS.finishBack} onPress={() => router.back()} />
      </View>
    );
  }

  function done() {
    if (!drill || index === null) return;
    if (!drill.done) {
      feel("drill");
      sfx("pop");
      const now = Date.now();
      const seconds = secondsOn(clock.current, drill.id, now);
      clock.current = resetDrill(clock.current, drill.id, now);
      here.current.set(drill.id, creditedMinutes({ completed: true, actual_seconds: cappedSeconds(seconds, drill.minutes) }));
      doneTeamDrill(drill.id, seconds, clockOn);
    }
    const doneNow = new Set([...drills.filter((d) => d.done).map((d) => d.id), drill.id]);
    const next = drills.findIndex((d, i) => i > index && !doneNow.has(d.id));
    const wrap = next === -1 ? drills.findIndex((d) => !doneNow.has(d.id)) : next;
    if (wrap === -1) {
      setFinish([...here.current.values()].reduce((s, m) => s + m, 0));
      setTimeout(() => {
        feel("session");
        sfx("landed");
      }, reduce ? 200 : 500);
    } else {
      setIndex(wrap);
    }
  }

  if (finish !== null) {
    return (
      <Animated.View entering={FadeIn.duration(300)} style={[styles.fill, { justifyContent: "center", padding: 24 }]}>
        <View style={{ alignItems: "center" }}>
          <Ring size={170} stroke={10} value={1} from={0} duration={reduce ? 0 : 900}>
            <Icon name="check" size={52} stroke={color.gold} />
          </Ring>
          <Eyebrow style={{ marginTop: 28 }}>{card.header}</Eyebrow>
          <Head size={34} style={{ marginTop: 8, textAlign: "center" }}>
            {TEAM_DRILLS_WORDS.finishTitle}
          </Head>
          <Body size={16} style={{ marginTop: 10, textAlign: "center", color: clockOn ? color.bone : color.gold }}>
            {clockOn ? TEAM_DRILLS_WORDS.clockRunning : finishLine(finish)}
          </Body>
        </View>
        <Button style={{ marginTop: 36 }} label={TEAM_DRILLS_WORDS.finishBack} onPress={() => router.back()} />
      </Animated.View>
    );
  }

  const tiles = drill ? repsTiles(drill.reps, drill.minutes) : [];
  return (
    <Animated.View entering={FadeIn.duration(reduce ? 200 : 380)} style={styles.fill}>
      <View style={styles.video}>
        <Animated.View key={drill?.id} entering={FadeIn.duration(reduce ? 150 : 320)} exiting={FadeOut.duration(reduce ? 150 : 320)} style={StyleSheet.absoluteFill}>
          <DrillVideo src={drill?.video ?? null} poster={drill?.poster ?? null} autoplay={prefs.autoplay} />
        </Animated.View>
        <Shade id="team-vid" stops={[[0, 0.55], [0.22, 0], [0.62, 0], [1, 1]]} />
      </View>

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <Press onPress={() => router.back()} style={styles.close} accessibilityLabel="Close. Your drills done so far are kept.">
          <Icon name="close" />
        </Press>
        <View style={styles.segs}>
          {drills.map((d, i) => (
            <Press key={d.id} onPress={() => setIndex(i)} style={styles.segHit} accessibilityLabel={`${d.title}${d.done ? ", done" : ""}`}>
              <View style={[styles.seg, d.done ? { backgroundColor: color.gold } : i === index ? { backgroundColor: color.bone } : null]} />
            </Press>
          ))}
        </View>
      </View>

      {drill ? (
        <Animated.View key={drill.id} entering={FadeIn.duration(reduce ? 150 : 300)} style={styles.info}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Eyebrow>{`${card.header} · ${(index ?? 0) + 1} of ${drills.length}`}</Eyebrow>
            {drill.done ? (
              <Disc size={22} earned>
                <Icon name="check" size={12} stroke="#1a1408" />
              </Disc>
            ) : null}
          </View>
          <Head size={32} style={{ marginTop: 8 }} numberOfLines={3}>
            {drill.title}
          </Head>
          <View style={styles.tiles}>
            {tiles.map((t) => (
              <View key={t.small} style={styles.tile}>
                <Head size={t.big.length > 14 ? 17 : 24} numberOfLines={2}>
                  {t.big}
                </Head>
                <Body dim size={12}>
                  {t.small}
                </Body>
              </View>
            ))}
          </View>
          {clockOn ? (
            <View style={styles.clockNote}>
              <Label size={13}>{TEAM_DRILLS_WORDS.clockRunning}</Label>
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      <View style={[styles.cta, { bottom: insets.bottom + 20 }]}>
        {plan ? (
          <Press onPress={() => setTimerOpen(true)} style={styles.timerBtn} accessibilityLabel="Start the set timer">
            <Icon name="timer" size={26} />
          </Press>
        ) : null}
        <Button style={{ flex: 1 }} label={drill?.done ? "Next" : "Done"} onPress={done} />
      </View>

      {timerOpen && plan && drill ? <SetTimer plan={plan} name={drill.title} onClose={() => setTimerOpen(false)} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  video: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  topBar: { position: "absolute", left: 14, right: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  segs: { flex: 1, flexDirection: "row", gap: 5 },
  segHit: { flex: 1, height: 44, justifyContent: "center" },
  seg: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.28)" },
  info: { position: "absolute", left: 0, right: 0, top: 440, paddingHorizontal: 20 },
  tiles: { flexDirection: "row", gap: 10, marginTop: 16 },
  tile: { flex: 1, minHeight: 70, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 14, paddingVertical: 12 },
  cta: { position: "absolute", left: 20, right: 20, flexDirection: "row", gap: 10 },
  clockNote: { marginTop: 12, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.6)" },
  timerBtn: { width: 60, height: 60, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
});
