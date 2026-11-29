import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";

// A VALUE THAT ONLY CHANGES WHILE THE PLAYER IS LOOKING. A tab stays alive
// behind the others, so a post made from another screen would move the Week
// tab's ring and friends board where nobody sees it. This holds the value a
// screen draws until the screen is in view, then lets it change a beat
// later, so the ring fills, the time counts up and a row climbs past a
// friend in front of the player.
const BEAT_MS = 350;

export function useWhenSeen<T>(value: T): T {
  const [seen, setSeen] = useState(false);
  const [shown, setShown] = useState(value);
  useFocusEffect(
    useCallback(() => {
      setSeen(true);
      return () => setSeen(false);
    }, [])
  );
  useEffect(() => {
    if (!seen || Object.is(shown, value)) return;
    const id = setTimeout(() => setShown(value), BEAT_MS);
    return () => clearTimeout(id);
  }, [seen, shown, value]);
  // nothing was drawn yet: there is nothing to hold back
  return shown === undefined || shown === null ? value : shown;
}

// A number that counts to its new value instead of jumping (the minutes on
// the Week ring after a post). The first value is shown as it is; with
// Reduce Motion the number just changes.
export function useCountTo(value: number, still: boolean, ms = 900): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (still || start === value) return setShown(value);
    const began = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - began) / ms);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))));
      if (k >= 1) clearInterval(id);
    }, 33);
    return () => clearInterval(id);
  }, [value, still, ms]);
  return shown;
}
