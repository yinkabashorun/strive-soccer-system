import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  SlideInDown,
  SlideOutDown,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clock, planKey, planLine, skipLabel, stepSeconds, timerNext, timerStart, type RepsPlan, type TimerStep } from "@shared/set-timer";
import { cue, feel } from "./feel";
import { TIMER_BEATS, timerRingTarget } from "./session-moment";
import { Body, Button, Head, Eyebrow, MetalFill } from "./ui";
import { color, metal } from "./theme";

// The drill's sets, timed (approved mock v4, screen 3): the website's own
// rules (lib/elite/set-timer.ts) walk the sets, a tone and a felt tap at
// every change. It never ticks the drill for the player and never invents a
// time the coach did not write.
//
// The film's sheet (film.src.js scene 7): it rises from the bottom over the
// drill and drops back when closed, on a dark gold light; the ring drains
// smoothly through each step, sets already done are metal, and in the last
// three seconds of a step the number beats once a second with the tick.
// Reduce Motion: the sheet fades, the number does not beat.
const WORD: Record<TimerStep["phase"], string> = {
  ready: "Get ready",
  work: "Go",
  rest: "Rest",
  between: "Ready when you are",
  done: "All sets done",
};

export function SetTimer({ plan, name, onClose }: { plan: RepsPlan; name: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const beat = useSharedValue(1);
  const [step, setStep] = useState<TimerStep>(() => timerStart(plan));
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const lastTick = useRef<number | null>(null);

  const enter = useCallback(
    (next: TimerStep) => {
      const secs = stepSeconds(plan, next);
      setStep(next);
      setPausedLeft(null);
      // the screen's own clock is brought up to this moment too, or the first
      // frame of a step counts the time the player spent before tapping
      const t = Date.now();
      setNow(t);
      setEndsAt(secs === null ? null : t + secs * 1000);
      lastTick.current = null;
      if (next.phase === "work") cue("go");
      else if (next.phase === "rest" || next.phase === "between") cue("rest");
      else if (next.phase === "done") cue("done");
      if (next.phase !== "ready") feel("drill");
    },
    [plan]
  );

  // The timer starts once for a drill's sets. It is keyed on what the sets
  // ARE (planKey), not on the object: the session behind it redraws with a
  // new object whenever a tick saves, and that must never restart a set.
  const key = planKey(plan);
  const enterRef = useRef(enter);
  enterRef.current = enter;
  const planRef = useRef(plan);
  planRef.current = plan;
  useEffect(() => {
    enterRef.current(timerStart(planRef.current));
  }, [key]);

  useEffect(() => {
    if (endsAt === null || pausedLeft !== null) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [endsAt, pausedLeft]);

  const total = stepSeconds(plan, step);
  const left = pausedLeft ?? (endsAt === null ? null : Math.max(0, (endsAt - now) / 1000));

  useEffect(() => {
    if (left === null || pausedLeft !== null) return;
    const whole = Math.ceil(left);
    if (whole <= 3 && whole >= 1 && lastTick.current !== whole) {
      lastTick.current = whole;
      cue("tick");
      // the number beats with the tick
      if (!reduce) beat.value = withSequence(withTiming(TIMER_BEATS.beat, { duration: 90 }), withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) }));
    }
    if (left <= 0) enter(timerNext(plan, step));
  }, [left, pausedLeft, enter, plan, step, reduce, beat]);

  const waiting = left === null && step.phase !== "done";
  // a rest, and the short count before a set, can always be cut short
  const skip = skipLabel(step);
  // where the ring stands, and where it runs to: worked out when the step
  // starts, pauses or resumes, never on each tick of the clock
  const paused = pausedLeft !== null;
  const ring = timerRingTarget(step.phase, total, paused ? pausedLeft : endsAt === null ? null : Math.max(0, (endsAt - Date.now()) / 1000), paused);
  const beatStyle = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));
  const after =
    step.phase === "work" && step.set < plan.sets
      ? plan.restSec
        ? `Then ${plan.restSec} seconds of rest`
        : "Then the next set when you're ready"
      : step.phase === "rest" || step.phase === "between"
        ? `Next: set ${step.set + 1} of ${plan.sets}`
        : step.phase === "work"
          ? "Last set"
          : step.phase === "ready"
            ? planLine(plan)
            : "";

  return (
    <Animated.View
      entering={reduce ? FadeIn.duration(250) : SlideInDown.duration(TIMER_BEATS.up).easing(Easing.out(Easing.cubic))}
      exiting={reduce ? FadeOut.duration(200) : SlideOutDown.duration(TIMER_BEATS.down).easing(Easing.in(Easing.cubic))}
      style={[StyleSheet.absoluteFill, styles.wrap]}
    >
      <Glow />
      <View style={{ alignItems: "center", marginTop: insets.top + 60, paddingHorizontal: 24 }}>
        <Head size={24} style={{ textAlign: "center" }} numberOfLines={2}>
          {name}
        </Head>
        <Body dim size={13} style={{ marginTop: 4 }}>
          {`Set ${Math.min(step.set, plan.sets)} of ${plan.sets}`}
        </Body>
      </View>
      <View style={{ alignItems: "center", marginTop: 40 }}>
        <TimerRing runKey={`${step.phase}:${step.set}:${endsAt ?? "-"}:${paused ? "p" : "r"}`} target={ring}>
          <Animated.View style={beatStyle}>
            <Head size={84}>{left === null ? (step.phase === "done" ? "Done" : "Go") : clock(left)}</Head>
          </Animated.View>
          <Eyebrow style={{ marginTop: 4 }}>{WORD[step.phase]}</Eyebrow>
        </TimerRing>
      </View>
      <View style={styles.sets}>
        {Array.from({ length: plan.sets }, (_, i) => {
          const done = i + 1 < step.set || step.phase === "done";
          return (
            <View key={i} style={[styles.set, i + 1 === step.set && step.phase !== "done" ? { backgroundColor: color.bone } : null]}>
              {done ? <MetalFill radius={4} /> : null}
            </View>
          );
        })}
      </View>
      <Body dim style={{ textAlign: "center", marginTop: 20 }}>
        {after}
      </Body>
      <View style={[styles.buttons, { bottom: insets.bottom + 24 }]}>
        {step.phase === "done" ? (
          <Button style={{ flex: 1 }} label="Back to the drill" onPress={onClose} />
        ) : (
          <>
            <Button style={{ flex: 1 }} quiet label="Close" onPress={onClose} />
            {waiting ? (
              <Button
                style={{ flex: 1 }}
                label={step.phase === "work" ? "Set done" : "Start set"}
                onPress={() => enter(timerNext(plan, step))}
              />
            ) : skip ? (
              <Button style={{ flex: 1 }} label={skip} onPress={() => enter(timerNext(plan, step))} />
            ) : (
              <Button
                style={{ flex: 1 }}
                label={pausedLeft !== null ? "Resume" : "Pause"}
                onPress={() => {
                  if (pausedLeft !== null) {
                    const t = Date.now();
                    setNow(t);
                    setEndsAt(t + pausedLeft * 1000);
                    setPausedLeft(null);
                  } else if (left !== null) setPausedLeft(left);
                }}
              />
            )}
          </>
        )}
      </View>
    </Animated.View>
  );
}

// The ring, draining smoothly: when a step starts, pauses or resumes it is
// set to where it stands and told to run down to empty over exactly the
// time left, so it moves every frame, not every tick of the clock. A pause
// holds it where it is. runKey changes only at those moments.
const RING = 300;
const STROKE = 14;
const R = (RING - STROKE) / 2;
const C = 2 * Math.PI * R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function TimerRing({ runKey, target, children }: { runKey: string; target: { from: number; to: number; ms: number }; children: ReactNode }) {
  const paint = `tr${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const p = useSharedValue(target.from);
  const targetRef = useRef(target);
  targetRef.current = target;
  useEffect(() => {
    const t = targetRef.current;
    cancelAnimation(p);
    if (t.ms > 0 && t.to !== t.from) {
      p.value = t.from;
      // the time left is information, not motion: it drains with Reduce
      // Motion on too (Reanimated would otherwise jump it straight to empty)
      p.value = withTiming(t.to, { duration: t.ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    } else {
      // a held ring settles where it stands; all sets done closes it
      p.value = withTiming(t.to, { duration: t.to === 1 ? TIMER_BEATS.close : 260, easing: Easing.out(Easing.cubic) });
    }
  }, [runKey, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value), strokeOpacity: p.value > 0.001 ? 1 : 0 }));
  return (
    <View style={{ width: RING, height: RING }}>
      <Svg width={RING} height={RING}>
        <Defs>
          <LinearGradient id={paint} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={metal.from} />
            <Stop offset="0.45" stopColor={metal.mid} />
            <Stop offset="1" stopColor={metal.to} />
          </LinearGradient>
        </Defs>
        <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={color.fill2} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          stroke={`url(#${paint})`}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={props}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>{children}</View>
    </View>
  );
}

// The film's light behind the timer: a dark gold glow high in the middle,
// going to black (film.html `.tm`).
function Glow() {
  const id = `tg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="38%" rx="110%" ry="65%" fx="50%" fy="38%">
          <Stop offset="0" stopColor="#17140b" />
          <Stop offset="0.62" stopColor="#000000" />
          <Stop offset="1" stopColor="#000000" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: color.black, zIndex: 20 },
  sets: { flexDirection: "row", justifyContent: "center", gap: 10, marginTop: 34 },
  set: { width: 46, height: 8, borderRadius: 4, backgroundColor: color.fill2, overflow: "hidden" },
  buttons: { position: "absolute", left: 20, right: 20, flexDirection: "row", gap: 10 },
});
