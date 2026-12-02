import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { countAt } from "./social-view";

// A number counting up to its real value: fast at first, settling on it
// (social-view.ts countAt, the same count as the posted moment). Only the
// real number is ever shown at the end. With Reduce Motion, or `run` off,
// it is simply the number.
export function useCountUp(total: number, { run = true, delay = 0, duration = 1000 }: { run?: boolean; delay?: number; duration?: number } = {}): number {
  const reduce = useReducedMotion();
  const live = run && !reduce && total > 0;
  const [shown, setShown] = useState(live ? 0 : total);
  useEffect(() => {
    if (!live) {
      setShown(total);
      return;
    }
    setShown(0);
    let timer: ReturnType<typeof setInterval> | null = null;
    const wait = setTimeout(() => {
      const start = Date.now();
      timer = setInterval(() => {
        const k = Math.min(1, (Date.now() - start) / duration);
        setShown(countAt(total, k));
        if (k >= 1 && timer) clearInterval(timer);
      }, 33);
    }, delay);
    return () => {
      clearTimeout(wait);
      if (timer) clearInterval(timer);
    };
  }, [total, live, delay, duration]);
  return shown;
}
