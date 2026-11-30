import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { countDone, countValue } from "./count-up";

// A VALUE THAT ONLY CHANGES WHILE THE PLAYER IS LOOKING. A tab stays alive
// behind the others, so a post made from another screen would move the Week
// tab's ring and friends board where nobody sees it. This holds the value a
// screen draws until the screen is in view, then lets it change a beat
// later, so the ring fills, the time counts up and a row climbs past a
// friend in front of the player.
//
// `key`: remember what was on screen past the screen itself (Home is drawn
// again after some trips away). The next time a screen with the same key
// opens it starts from what the player last saw, so a session finished in
// between still fills the ring in front of them. A new key (a new week)
// starts from the value as it is.
const BEAT_MS = 350;
const memory = new Map<string, unknown>();
const isEmpty = (v: unknown) => v === undefined || v === null;

export function useWhenSeen<T>(value: T, key?: string | null): T {
  const [seen, setSeen] = useState(false);
  const recalled = (): T => (key && memory.has(key) ? (memory.get(key) as T) : value);
  const [shown, setShown] = useState<T>(recalled);
  const heldKey = useRef(key);
  useFocusEffect(
    useCallback(() => {
      setSeen(true);
      return () => setSeen(false);
    }, [])
  );
  // the first real value, or a new key: drawn as it is, nothing to hold back
  useEffect(() => {
    if (heldKey.current !== key) {
      heldKey.current = key;
      setShown(recalled());
    } else if (isEmpty(shown) && !isEmpty(value)) {
      setShown(recalled());
    }
    // `recalled` reads key and value, both in the list
  }, [key, value, shown]);
  useEffect(() => {
    if (!seen || Object.is(shown, value)) return;
    if (isEmpty(shown)) return;
    const id = setTimeout(() => setShown(value), BEAT_MS);
    return () => clearTimeout(id);
  }, [seen, shown, value]);
  useEffect(() => {
    if (key && !isEmpty(shown)) memory.set(key, shown);
  }, [key, shown]);
  // nothing was drawn yet: there is nothing to hold back
  return isEmpty(shown) ? recalled() : shown;
}

// The screen has been in view at least once (a tab is drawn when it opens,
// but a pushed screen can be drawn behind another).
function useSeenOnce(): boolean {
  const [seen, setSeen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setSeen(true);
    }, [])
  );
  return seen;
}

export type CountOptions = {
  // how long one count takes
  ms?: number;
  // wait this long before counting (a row lower on the board)
  delay?: number;
  // the film counts every number from 0 the first time a screen opens.
  // Off for a number that should only move when it changed (Home).
  first?: boolean;
  // a new value of this counts the number up from 0 again (pull to refresh)
  replay?: number;
};

// A number that counts to its new value instead of jumping (the minutes on
// the Week ring after a post). The first time the screen is in view it
// counts up from 0 (unless `first` is off); after that it counts from what
// is on screen to the new value, and a re-render with the same value does
// nothing. With Reduce Motion the number just changes.
export function useCountTo(value: number, still: boolean, o: CountOptions = {}): number {
  const { ms = 900, delay = 0, first = true, replay = 0 } = o;
  const seen = useSeenOnce();
  const start = first && !still ? 0 : value;
  const [shown, setShown] = useState(start);
  // what is on the screen right now: the next count starts from here
  const onScreen = useRef(start);
  const lastReplay = useRef(replay);
  useEffect(() => {
    if (!seen) return;
    let from = onScreen.current;
    if (replay !== lastReplay.current) {
      lastReplay.current = replay;
      if (!still) from = 0;
    }
    if (still || from === value) {
      onScreen.current = value;
      setShown(value);
      return;
    }
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const t = Date.now() - began;
      const v = countValue(from, value, t, ms, delay);
      onScreen.current = v;
      setShown(v);
      if (!countDone(t, ms, delay)) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, still, ms, delay, replay, seen]);
  return shown;
}
