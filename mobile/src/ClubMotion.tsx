import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { CLUB_MOTION, countBetween, leadFor, newlySeen } from "./club-view";
import { color } from "./theme";

// The motion the club screens are built from (the walkthrough film's club
// screens, marketing/app-redesign/film/film.src.js clubs()). Every piece
// has a Reduce Motion version: no travel and no scale, only a fade, and a
// number is simply its number.

// The film's overshoot ("back", 1.4): past the size for a moment, then
// settling on it.
const OVERSHOOT = Easing.out(Easing.back(1.4));
const SETTLE = Easing.out(Easing.cubic);
const FADE_MS = 220;

// Pops in from `from` with the overshoot, fading in over the first half.
export function PopIn({
  children,
  delay = 0,
  from = CLUB_MOTION.cardFrom,
  ms = CLUB_MOTION.cardMs,
  go = true,
  style,
}: {
  children: ReactNode;
  delay?: number;
  from?: number;
  ms?: number;
  go?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!go) return;
    p.value = withDelay(delay, withTiming(1, { duration: reduce ? FADE_MS : ms, easing: reduce ? Easing.linear : OVERSHOOT }));
  }, [go, delay, ms, reduce, p]);
  const a = useAnimatedStyle(() =>
    reduce ? { opacity: p.value } : { opacity: Math.min(1, p.value * 2), transform: [{ scale: from + (1 - from) * p.value }] }
  );
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

// Rises `by` points into place while it fades in.
export function Rise({
  children,
  delay = 0,
  by = 18,
  ms = 450,
  go = true,
  style,
}: {
  children: ReactNode;
  delay?: number;
  by?: number;
  ms?: number;
  go?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!go) return;
    p.value = withDelay(delay, withTiming(1, { duration: reduce ? FADE_MS : ms, easing: SETTLE }));
  }, [go, delay, ms, reduce, p]);
  const a = useAnimatedStyle(() => (reduce ? { opacity: p.value } : { opacity: p.value, transform: [{ translateY: (1 - p.value) * by }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

// A number that counts up from 0 the first time it is allowed to (`go`),
// then from where it stands to each new value. With Reduce Motion it is
// just the number. What a screen reader says should be the real value, not
// this one: put the value in the label.
export function useCountIn(value: number, { go, still, ms = CLUB_MOTION.countMs, delay = 0 }: { go: boolean; still: boolean; ms?: number; delay?: number }): number {
  const [shown, setShown] = useState(still ? value : 0);
  const now = useRef(shown);
  useEffect(() => {
    if (still) {
      now.current = value;
      setShown(value);
      return;
    }
    if (!go) return;
    const start = now.current;
    if (start === value) return;
    let every: ReturnType<typeof setInterval> | undefined;
    const wait = setTimeout(() => {
      const began = Date.now();
      every = setInterval(() => {
        const k = Math.min(1, (Date.now() - began) / ms);
        const n = countBetween(start, value, k);
        now.current = n;
        setShown(n);
        if (k >= 1) clearInterval(every);
      }, 33);
    }, delay);
    return () => {
      clearTimeout(wait);
      if (every) clearInterval(every);
    };
  }, [value, go, still, ms, delay]);
  return shown;
}

// The matchup's bar: this club's share in bone, filling from nothing once
// it is in view; the other club's share in a dim bone. `share` is the
// club's share of the two times (social-view.ts matchupSplit).
export function SplitBar({ share, go = true, delay = 0, style }: { share: number; go?: boolean; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? share : 0);
  useEffect(() => {
    if (reduce) {
      p.value = share;
      return;
    }
    if (!go) return;
    p.value = withDelay(delay, withTiming(share, { duration: CLUB_MOTION.barMs, easing: SETTLE }));
  }, [share, go, delay, reduce, p]);
  const mine = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, p.value)) * 100}%` }));
  return (
    <View style={[styles.track, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.mine, mine]} />
      <View style={styles.theirs} />
    </View>
  );
}

// Which sections of a scrolling page have come into view. A section hands
// `at(key)` to its own onLayout; the page calls `onBottom` with the
// bottom of what is on screen whenever it changes (scroll and layout).
// A section is seen once and stays seen. `lead(key, ms)` is the wait it
// keeps: its place in the page's arrival when it was on screen as the page
// first drew, none when the player scrolled to it (club-view.ts leadFor).
export function useSeenSections(): {
  at: (key: string) => (e: LayoutChangeEvent) => void;
  onBottom: (bottom: number) => void;
  seen: (key: string) => boolean;
  lead: (key: string, ms: number) => number;
} {
  const tops = useRef(new Map<string, number>());
  const bottom = useRef(0);
  const firstAt = useRef<number | undefined>(undefined);
  const seenAt = useRef(new Map<string, number>());
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const seenRef = useRef(seen);
  const check = useCallback(() => {
    const fresh = newlySeen(tops.current, bottom.current, seenRef.current);
    if (!fresh.length) return;
    const now = Date.now();
    firstAt.current ??= now;
    const next = new Set(seenRef.current);
    for (const k of fresh) {
      next.add(k);
      seenAt.current.set(k, now);
    }
    seenRef.current = next;
    setSeen(next);
  }, []);
  const at = useCallback(
    (key: string) => (e: LayoutChangeEvent) => {
      tops.current.set(key, e.nativeEvent.layout.y);
      check();
    },
    [check]
  );
  const onBottom = useCallback(
    (b: number) => {
      if (b <= bottom.current) return;
      bottom.current = b;
      check();
    },
    [check]
  );
  return { at, onBottom, seen: (key: string) => seen.has(key), lead: (key: string, ms: number) => leadFor(seenAt.current.get(key), firstAt.current, ms) };
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", gap: 3, height: 8 },
  mine: { height: 8, borderRadius: 4, backgroundColor: color.bone },
  theirs: { flex: 1, height: 8, borderRadius: 4, backgroundColor: "rgba(242,239,232,0.22)" },
});
