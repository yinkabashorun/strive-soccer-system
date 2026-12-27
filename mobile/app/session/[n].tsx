import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { POST_SESSION_ROW } from "@shared/one-app";
import { whyNotifications, type NoticeWho } from "@shared/notices";
import { featureOn } from "@shared/tiers";
import { hasTrain } from "@/navigation";
import { useKeepAwake } from "expo-keep-awake";
import { PassBallScreen } from "@/Ball";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { countInNext, countInWanted, nextMilestone } from "@shared/experience";
import { afterSessionLine, milestoneCrossed, milestoneEarnedLine, milestoneLabel, nextStep } from "@shared/session-flow";
import { parseReps } from "@shared/set-timer";
import { fmtDuration } from "@shared/time-trained";
import type { AppSession, AppWeek } from "@shared/app-contract";
import { newClock, resetDrill, secondsOn, showDrill } from "@shared/drill-clock";
import { cappedSeconds, creditedMinutes } from "@shared/time-trained";
import { useMe, useNoticePrefs, useSaveNoticePrefs, useToggleDrill, useWeek } from "@/api/queries";
import { useRefused, useTicks } from "@/outbox";
import { REFUSED_LINE, UNSENT_LINE } from "@/outbox-core";
import { CountIn, type CountState } from "@/CountIn";
import { countBeat } from "@/count-feel";
import { DrillVideo } from "@/DrillVideo";
import { MetalText } from "@/MetalText";
import { SetTimer } from "@/SetTimer";
import { Shade } from "@/Shade";
import { drillEyebrow, repsTiles } from "@/drill-view";
import { cue, feel, sfx, tick } from "@/feel";
import { COUNT_BEATS, DONE_BEATS, FINISH_BEATS, TICK_EVERY_MS, countInEyebrow, countInLine, finishCount, medalAwayLine, popScale, pulseScale } from "@/session-moment";
import { Sparks } from "@/Sparks";
import { usePrefs } from "@/prefs";
import { askForRating, setSessionOpen } from "@/rating";
import { turnOnNotifications } from "@/push";
import { ReminderChips } from "@/NoticeChoices";
import { Body, Button, Disc, Eyebrow, Head, Icon, Label, Press, Ring, styles as ui } from "@/ui";
import { color, metal } from "@/theme";

// The session player, as the walkthrough film has it (film.src.js scenes 6
// to 8, src/session-moment.ts holds the beats): the session's photo grows
// out of its card to the whole screen and a gold ring counts 3, 2, 1 (a tap
// skips it); then one drill at a time with its demo looping on mute, the
// coach's sets, the set timer rising as a sheet, and one big Done. Done
// turns into a check with a small pop and a light tap, that drill's bar
// fills gold, and the next drill slides in. The last one opens the finish:
// the ring closes and pulses, the flecks burst, the minutes count up in
// metal, the next milestone overshoots into place. The screen stays awake
// the whole time.
export default function SessionPlayer() {
  useKeepAwake();
  const { n } = useLocalSearchParams<{ n: string }>();
  const router = useRouter();
  const week = useWeek().data;
  const session = week?.sessions.find((s) => String(s.n) === n) ?? null;

  if (!week || !session) {
    return (
      <View style={[styles.fill, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
        <Body dim style={{ textAlign: "center" }}>
          This session is not in your week any more.
        </Body>
        <Button style={{ marginTop: 18, alignSelf: "stretch" }} label="Back home" onPress={() => router.back()} />
      </View>
    );
  }
  return <Player week={week} session={session} />;
}

type Phase = "count" | "drill" | "finish" | "pass";
type FinishFacts = { added: number; weekDone: boolean; left: number };

// Said only after a session that added no time: how time trained counts.
export const TIME_COUNTS_LINE = "Your time counts from when a drill opens to when you tap Done.";

// The drill on screen leaves 40 points to the left and the next one comes
// in 40 points from the right a moment later (the film's own distance, not
// a whole screen).
const SLIDE_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: DONE_BEATS.slide }] },
  100: { opacity: 1, transform: [{ translateX: 0 }], easing: Easing.out(Easing.cubic) },
})
  .delay(DONE_BEATS.inDelay)
  .duration(DONE_BEATS.in);
const SLIDE_OUT = new Keyframe({
  0: { opacity: 1, transform: [{ translateX: 0 }] },
  100: { opacity: 0, transform: [{ translateX: -DONE_BEATS.slide }], easing: Easing.in(Easing.quad) },
}).duration(DONE_BEATS.out);

function Player({ week, session }: { week: AppWeek; session: AppSession }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const me = useMe();
  const [prefs] = usePrefs();
  const toggle = useToggleDrill();
  const drills = session.drills;
  const firstOpen = drills.findIndex((d) => !d.completed);
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [phase, setPhase] = useState<Phase>(() =>
    countInWanted(drills, {}, firstOpen === -1 ? 0 : firstOpen) ? "count" : "drill"
  );
  const [count, setCount] = useState<CountState>("intro");
  const [timerOpen, setTimerOpen] = useState(false);
  // the drill whose Done is showing its check, for a moment, before the
  // next one comes in
  const [checking, setChecking] = useState<string | null>(null);
  const moving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (moving.current) clearTimeout(moving.current);
  }, []);
  // The ACTUAL minutes this sitting adds: for each drill ticked since the
  // session opened, the time it really took (the clock below), counted by
  // the server's own rule.
  const doneHere = useRef(new Map<string, number>());
  const clock = useRef(newClock());
  const [finish, setFinish] = useState<FinishFacts | null>(null);

  // while this screen is open the App Store rating is never asked (src/rating.ts)
  useEffect(() => {
    setSessionOpen(true);
    return () => setSessionOpen(false);
  }, []);

  // The count-in: the session's photo and name, then 3, 2, 1, each felt
  // and heard, and a firmer beat as the session starts.
  useEffect(() => {
    if (phase !== "count") return;
    if (count === "go") {
      countBeat("go");
      cue("go");
      setPhase("drill");
      return;
    }
    const id = setTimeout(() => setCount((c) => countInNext(c, "tick")), count === "intro" ? COUNT_BEATS.first : COUNT_BEATS.step);
    if (count !== "intro") {
      countBeat("number");
      cue("tick");
    }
    return () => clearTimeout(id);
  }, [phase, count]);

  const drill = drills[index];
  // the clock runs for the drill that is on screen, and for nothing else
  const onScreen = phase === "drill" && drill ? drill.id : null;
  useEffect(() => {
    clock.current = showDrill(clock.current, onScreen, Date.now());
  }, [onScreen]);
  const skills = drills.filter((d) => d.kind === "skill");
  // read from the words, not the object: the same drill comes back as a new
  // object each time a tick saves, and its timer must not start over
  const reps = drill?.reps ?? null;
  const plan = useMemo(() => (reps ? parseReps(reps) : null), [reps]);

  function done() {
    if (!drill || checking) return;
    const fresh = !drill.completed;
    if (fresh) {
      feel("drill");
      // the video's sound for a drill done
      sfx("pop");
      const now = Date.now();
      const seconds = secondsOn(clock.current, drill.id, now);
      clock.current = resetDrill(clock.current, drill.id, now);
      doneHere.current.set(drill.id, creditedMinutes({ completed: true, actual_seconds: cappedSeconds(seconds, drill.minutes) }));
      toggle.mutate({ id: drill.id, completed: true, seconds });
    }
    const doneMap = Object.fromEntries(drills.map((d) => [d.id, d.id === drill.id ? true : d.completed]));
    // nextStep reads only each row's id and completed (lib/elite/session-flow.ts)
    const next = nextStep(drills as unknown as Parameters<typeof nextStep>[0], doneMap, index);
    const move = () => {
      moving.current = null;
      setChecking(null);
      if (next === -1) {
        const added = [...doneHere.current.values()].reduce((sum, m) => sum + m, 0);
        const plan = week.sessions.filter((s) => !s.extra);
        const left = plan.filter((s) => !s.complete && s.n !== session.n).length;
        const weekDone = !session.extra && left === 0;
        setFinish({ added, weekDone, left });
        setPhase("finish");
        // as the ring closes and pulses: felt and heard, stronger when the
        // week is done
        setTimeout(() => {
          feel(weekDone ? "week" : "session");
          sfx(weekDone ? "passed" : "landed");
        }, reduce ? 300 : FINISH_BEATS.pulse);
      } else {
        setIndex(next);
      }
    };
    if (fresh) {
      // the check holds for a moment, then the next drill
      setChecking(drill.id);
      moving.current = setTimeout(move, reduce ? 300 : DONE_BEATS.check);
    } else {
      move();
    }
  }

  if (phase === "count") {
    return (
      <CountIn
        state={count}
        image={session.image}
        eyebrow={countInEyebrow(week.sessions, session.n)}
        headline={session.headline ?? session.name}
        line={countInLine(drills.length, session.minutesTotal)}
        onSkip={() => setCount("go")}
      />
    );
  }

  function leaveSession() {
    router.back();
    // the last session of the week, finished and closed: one of the good
    // moments to ask for a rating, once the session has gone
    if (finish?.weekDone) setTimeout(() => void askForRating("member_week_done"), 1200);
  }

  if (phase === "pass") return <PassBallScreen onDone={leaveSession} />;

  if (phase === "finish" && finish) {
    return (
      <Finish
        name={me.data?.viewer.firstName ?? ""}
        week={week}
        drillIds={drills.map((d) => d.id)}
        finish={finish}
        askPush={!prefs.pushAsked}
        // only what this player will really be told about
        who={{ coachTime: featureOn(me.data?.player?.tier, "coachChat"), friends: hasTrain(me.data?.state) }}
        onHome={() => {
          // a player with friends in the app is asked to pass the ball first
          // (src/Ball.tsx PassBallScreen; it moves straight on when there is
          // nobody to pass to)
          if (hasTrain(me.data?.state)) setPhase("pass");
          else leaveSession();
        }}
        // a member with friends in the app (one-app.ts): one quiet row. A
        // session that added no time has nothing to post.
        onPost={
          hasTrain(me.data?.state) && finish.added >= 1
            ? () => router.replace(`/post?session=${week.week}-${session.n}&min=${finish.added}` as Href)
            : undefined
        }
      />
    );
  }

  const tiles = drill ? repsTiles(drill.reps, drill.minutes) : [];
  const shownDone = (id: string, completed: boolean) => completed || checking === id;
  return (
    <Animated.View entering={FadeIn.duration(reduce ? 200 : 380)} style={styles.fill}>
      <View style={styles.video}>
        {/* one demo fades into the next */}
        <Animated.View
          key={drill?.id}
          entering={FadeIn.duration(reduce ? 150 : 320)}
          exiting={FadeOut.duration(reduce ? 150 : 320)}
          style={StyleSheet.absoluteFill}
        >
          <DrillVideo src={drill?.video ?? null} poster={drill?.poster ?? null} autoplay={prefs.autoplay} />
        </Animated.View>
        <Shade id="vid" stops={[[0, 0.55], [0.22, 0], [0.62, 0], [1, 1]]} />
      </View>

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <Press onPress={() => router.back()} style={styles.close} accessibilityLabel="Close the session. Your place is kept.">
          <Icon name="close" />
        </Press>
        <View style={styles.segs}>
          {drills.map((d, i) => (
            <Pressable key={d.id} onPress={() => !checking && setIndex(i)} style={styles.segHit} accessibilityLabel={`${d.name}${d.completed ? ", done" : ""}`}>
              <Seg done={shownDone(d.id, d.completed)} on={i === index} reduce={reduce} />
            </Pressable>
          ))}
        </View>
      </View>

      {drill ? (
        <Animated.View
          key={drill.id}
          entering={reduce ? FadeIn.duration(200) : SLIDE_IN}
          exiting={reduce ? FadeOut.duration(150) : SLIDE_OUT}
          style={styles.info}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Eyebrow>{drillEyebrow(drill.kind, skills.findIndex((s) => s.id === drill.id), skills.length)}</Eyebrow>
            {drill.completed && checking !== drill.id ? (
              <Animated.View entering={FadeIn.duration(250)}>
                <Disc size={22} earned>
                  <Icon name="check" size={12} stroke="#1a1408" />
                </Disc>
              </Animated.View>
            ) : null}
          </View>
          <Head size={34} style={{ marginTop: 8 }} numberOfLines={3}>
            {drill.name}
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
          {drill.notes ? (
            <Body dim size={13.5} style={{ marginTop: 12 }} numberOfLines={3}>
              {drill.notes}
            </Body>
          ) : null}
        </Animated.View>
      ) : null}

      <View style={[styles.cta, { bottom: insets.bottom + 20 }]}>
        {plan ? (
          <Press onPress={() => setTimerOpen(true)} style={styles.timerBtn} accessibilityLabel="Start the set timer">
            <Icon name="timer" size={26} />
          </Press>
        ) : null}
        <DoneButton
          checking={Boolean(drill && checking === drill.id)}
          label={drill?.completed ? "Next" : "Done"}
          onPress={done}
          reduce={reduce}
          style={{ flex: 1 }}
        />
      </View>
      {drill?.completed && !checking ? (
        <Pressable
          onPress={() => {
            doneHere.current.delete(drill.id);
            clock.current = resetDrill(clock.current, drill.id, Date.now());
            toggle.mutate({ id: drill.id, completed: false });
          }}
          style={[styles.undo, { bottom: insets.bottom + 88 }]}
          accessibilityRole="button"
        >
          <Label dim size={13}>
            Not done yet
          </Label>
        </Pressable>
      ) : null}

      {timerOpen && plan && drill ? <SetTimer plan={plan} name={drill.name} onClose={() => setTimerOpen(false)} /> : null}
    </Animated.View>
  );
}

// The one big button. Tapped Done, it turns into a check for a moment and
// pops 3% (the film's own size), then the next drill comes in.
function DoneButton({ checking, label, onPress, reduce, style }: { checking: boolean; label: string; onPress: () => void; reduce: boolean; style?: StyleProp<ViewStyle> }) {
  const pop = useSharedValue(0);
  useEffect(() => {
    if (!checking || reduce) return;
    pop.value = 0;
    pop.value = withTiming(1, { duration: DONE_BEATS.pop, easing: Easing.out(Easing.quad) });
  }, [checking, reduce, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: popScale(pop.value) }] }));
  return (
    <Animated.View style={[style, popStyle]}>
      <Press onPress={onPress} accessibilityLabel={checking ? "Done" : label} style={ui.button}>
        {checking ? (
          <Animated.View entering={reduce ? FadeIn.duration(120) : CHECK_IN}>
            <Icon name="check" size={30} stroke={color.black} />
          </Animated.View>
        ) : (
          <Text style={ui.buttonText}>{label}</Text>
        )}
      </Press>
    </Animated.View>
  );
}
const CHECK_IN = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.6 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.out(Easing.back(1.6)) },
}).duration(220);

// One drill's bar at the top: bone while it is on screen, and it fills gold
// from the left the moment the drill is done.
function Seg({ done, on, reduce }: { done: boolean; on: boolean; reduce: boolean }) {
  const fill = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    fill.value = reduce ? (done ? 1 : 0) : withTiming(done ? 1 : 0, { duration: 320, easing: Easing.out(Easing.cubic) });
  }, [done, reduce, fill]);
  const a = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={[styles.seg, on ? { backgroundColor: color.bone } : null]}>
      <Animated.View style={[styles.segFill, a]} />
    </View>
  );
}

// Rises into place after `delay`: 16 points with the film's ease, or, for
// the medal row, 24 points with a small overshoot. Reduce Motion: it only
// fades in.
function Rise({ delay, dy = 16, back, duration = 500, children, style }: { delay: number; dy?: number; back?: boolean; duration?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    k.value = withDelay(
      reduce ? Math.min(delay, 500) : delay,
      withTiming(1, { duration: reduce ? 300 : duration, easing: reduce ? Easing.linear : back ? Easing.out(Easing.back(1.4)) : Easing.out(Easing.cubic) })
    );
    // once, when the finish opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const a = useAnimatedStyle(() => {
    const o = Math.max(0, Math.min(1, back ? k.value * 2 : k.value));
    if (reduce) return { opacity: Math.max(0, Math.min(1, k.value)) };
    return { opacity: o, transform: back ? [{ translateY: (1 - k.value) * dy }, { scale: 0.96 + 0.04 * k.value }] : [{ translateY: (1 - k.value) * dy }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

function Finish({
  name,
  week,
  drillIds,
  finish,
  askPush,
  onHome,
  onPost,
  who,
}: {
  name: string;
  week: AppWeek;
  drillIds: string[];
  finish: FinishFacts;
  askPush: boolean;
  onHome: () => void;
  onPost?: () => void;
  who: NoticeWho;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? finish.added : 0);
  // "time": they just said yes, and are asked once when they usually
  // train, so the one daily reminder comes then. One tap answers and it is
  // gone; doing nothing skips it. Never asked at sign-up or at launch, and
  // not asked at all while the answer cannot be stored.
  const [push, setPush] = useState<"ask" | "time" | "done" | "skip">(askPush ? "ask" : "skip");
  const noticePrefs = useNoticePrefs();
  const saveNoticePrefs = useSaveNoticePrefs();
  const reminder = noticePrefs.data?.reminder ?? null;

  // The minutes count up while the ring closes, with a soft tick under
  // them as they climb (never closer than TICK_EVERY_MS).
  useEffect(() => {
    if (reduce || finish.added <= 0) return;
    const start = Date.now();
    let last = 0;
    let lastTick = 0;
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / FINISH_BEATS.ring);
      const v = finishCount(finish.added, k);
      if (v !== last) {
        last = v;
        setShown(v);
        const t = Date.now();
        if (t - lastTick >= TICK_EVERY_MS && k < 1) {
          lastTick = t;
          tick();
        }
      }
      if (k >= 1) clearInterval(id);
    }, 33);
    return () => clearInterval(id);
  }, [finish.added, reduce]);

  // the ring pulses as it closes, and the flecks burst out of it
  const pulse = useSharedValue(0);
  const glow = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    glow.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
    pulse.value = withDelay(FINISH_BEATS.pulse, withTiming(1, { duration: FINISH_BEATS.pulseFor, easing: Easing.linear }));
  }, [reduce, pulse, glow]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulseScale(pulse.value) }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  // All time is the week's own figure (the server's total with this phone's
  // unsent ticks laid over it), never a sum kept on the side: once every
  // tick is saved it IS the server's number.
  const total = week.totalMinutes;
  const crossed = milestoneCrossed(Math.max(0, total - finish.added), total);
  const next = nextMilestone(total);
  // The truth about saving: a drill the server refused, or ticks still on
  // their way.
  const ticks = useTicks();
  const refused = useRefused();
  const notSaved = drillIds.some((id) => refused.includes(id));
  const unsent = ticks.length > 0;
  const plan = week.sessions.filter((s) => !s.extra);
  const doneCount = plan.length - finish.left;
  // all time climbs with the minutes, from where it stood to where it stands
  const allTime = Math.max(0, total - finish.added) + shown;

  const ringSize = push === "ask" ? 200 : 240;
  return (
    <View style={styles.fill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glowStyle]}>
        <FinishLight />
      </Animated.View>
      <ScrollView
        style={styles.clear}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center", marginTop: insets.top + (push === "ask" ? 30 : 70) }}>
          <Animated.View style={[{ width: ringSize, height: ringSize }, pulseStyle]}>
            {!reduce ? <Sparks burst delay={FINISH_BEATS.burst} duration={FINISH_BEATS.burstFor} /> : null}
            <Ring size={ringSize} stroke={12} value={1} track="rgba(200,168,88,0.16)" duration={FINISH_BEATS.ring}>
              {finish.added > 0 ? (
                <>
                  <MetalText text={`+${shown}`} size={72} width={ringSize - 40} label={`Plus ${finish.added} ${finish.added === 1 ? "minute" : "minutes"}`} />
                  <Eyebrow gold={false}>{finish.added === 1 ? "Minute" : "Minutes"}</Eyebrow>
                </>
              ) : (
                // Under a minute on the clock (the drills were tapped through):
                // never a "+0". The ring says what was done, and the line under
                // the title says how time counts (Coach Yinka, Nov 30 2026: no
                // fake stats, and make people proud of their progress).
                <>
                  <MetalText text={`${drillIds.length}`} size={72} width={ringSize - 40} label={`${drillIds.length} ${drillIds.length === 1 ? "drill" : "drills"} done`} />
                  <Eyebrow gold={false}>{drillIds.length === 1 ? "Drill done" : "Drills done"}</Eyebrow>
                </>
              )}
            </Ring>
          </Animated.View>
          <Rise delay={FINISH_BEATS.title} style={{ alignItems: "center", paddingHorizontal: 24 }}>
            <Head size={38} style={{ marginTop: 22, textAlign: "center" }}>
              {finish.weekDone ? `Week ${week.week} complete` : `Session done, ${name}`}
            </Head>
            <Body dim style={{ marginTop: 8, textAlign: "center" }}>
              {afterSessionLine(finish.left)}
            </Body>
            {finish.added === 0 ? (
              <Body dim size={13} style={{ marginTop: 6, textAlign: "center" }}>
                {TIME_COUNTS_LINE}
              </Body>
            ) : null}
          </Rise>
        </View>
        <Rise delay={FINISH_BEATS.stats} style={styles.stats}>
          <View style={styles.stat}>
            <Head size={26}>{`${doneCount} / ${plan.length}`}</Head>
            <Body dim size={12}>sessions this week</Body>
          </View>
          <View style={styles.stat}>
            <Head size={26}>{fmtDuration(allTime)}</Head>
            <Body dim size={12}>trained, all time</Body>
          </View>
        </Rise>
        {crossed || next ? (
          <Rise delay={FINISH_BEATS.medal} duration={FINISH_BEATS.medalFor} dy={24} back style={styles.medal}>
            <MedalLight />
            <Disc size={52} earned={Boolean(crossed)}>
              <Head size={18} style={{ color: crossed ? "#1a1408" : color.faint }}>{`${crossed ?? next!.hours}H`}</Head>
            </Disc>
            <View style={{ flex: 1 }}>
              <Label size={16}>{crossed ? milestoneLabel(crossed) : `Next up: ${milestoneLabel(next!.hours)}`}</Label>
              <Body dim size={13}>
                {crossed ? milestoneEarnedLine(crossed) : medalAwayLine(next!.minutesAway, finish.added)}
              </Body>
            </View>
          </Rise>
        ) : null}
        {notSaved || unsent ? (
          <Body dim={!notSaved} size={13} style={{ marginHorizontal: 24, marginTop: 14, textAlign: "center" }}>
            {notSaved ? REFUSED_LINE : UNSENT_LINE}
          </Body>
        ) : null}
        {/* In the flow under the rest (never laid over the medal), at the bottom. */}
        <View style={{ flexGrow: 1 }} />
        <Rise delay={FINISH_BEATS.cta} dy={0} duration={400} style={{ marginHorizontal: 20, marginTop: 16, gap: 10 }}>
          {push === "ask" ? (
            <View style={styles.ask}>
              <Label>Turn on notifications?</Label>
              <Body dim size={13} style={{ marginTop: 4 }}>
                {whyNotifications(who)}
              </Body>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <Button style={{ flex: 1 }} quiet label="Not now" onPress={() => setPush("skip")} />
                <Button
                  style={{ flex: 1 }}
                  label="Turn on"
                  onPress={() => {
                    void turnOnNotifications()
                      .then((on) => setPush(on && reminder ? "time" : "done"))
                      .catch(() => setPush("done"));
                  }}
                />
              </View>
            </View>
          ) : null}
          {push === "time" && reminder ? (
            <View style={styles.ask}>
              <Label>{reminder.question}</Label>
              <Body dim size={13} style={{ marginTop: 4 }}>
                One reminder a day, at that time, on days you have a session left.
              </Body>
              <ReminderChips
                choices={reminder.choices}
                chosen={null}
                onPick={(key) => {
                  saveNoticePrefs.mutate({ reminder: key });
                  setPush("done");
                }}
              />
            </View>
          ) : null}
          <Button label="Back home" onPress={onHome} />
          {onPost ? (
            <Press onPress={onPost} style={styles.postRow} accessibilityLabel={POST_SESSION_ROW}>
              <Label dim size={15}>
                {POST_SESSION_ROW}
              </Label>
            </Press>
          ) : null}
        </Rise>
      </ScrollView>
    </View>
  );
}

// The film's light behind the finish: warm gold high in the middle, going
// to black (film.html `.cp`).
function FinishLight() {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id="finishLight" cx="50%" cy="30%" rx="85%" ry="50%" fx="50%" fy="30%">
          <Stop offset="0" stopColor="#221c0d" />
          <Stop offset="0.48" stopColor="#0a0805" />
          <Stop offset="0.76" stopColor="#000000" />
          <Stop offset="1" stopColor="#000000" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#finishLight)" />
    </Svg>
  );
}

// The medal row's gold, strongest at the medal and fading across.
function MedalLight() {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id="medalRow" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={metal.mid} stopOpacity={0.16} />
          <Stop offset="1" stopColor={metal.mid} stopOpacity={0.03} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#medalRow)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  clear: { flex: 1, backgroundColor: "transparent" },
  postRow: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  video: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  topBar: { position: "absolute", left: 14, right: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  segs: { flex: 1, flexDirection: "row", gap: 5 },
  segHit: { flex: 1, height: 44, justifyContent: "center" },
  seg: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.28)", overflow: "hidden" },
  segFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: color.gold },
  info: { position: "absolute", left: 0, right: 0, top: 440, paddingHorizontal: 20 },
  tiles: { flexDirection: "row", gap: 10, marginTop: 16 },
  tile: { flex: 1, minHeight: 70, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 14, paddingVertical: 12 },
  cta: { position: "absolute", left: 20, right: 20, flexDirection: "row", gap: 10 },
  timerBtn: { width: 60, height: 60, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  undo: { position: "absolute", alignSelf: "center", minHeight: 44, paddingHorizontal: 16, justifyContent: "center" },
  stats: { flexDirection: "row", gap: 10, marginHorizontal: 20, marginTop: 28 },
  stat: { flex: 1, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: color.line, padding: 14 },
  medal: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 20, marginTop: 12, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: "rgba(200,168,88,0.38)", overflow: "hidden" },
  ask: { borderRadius: 20, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, padding: 16 },
});
