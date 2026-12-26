import { useEffect, useState } from "react";

// THE FEED IS DRAWN A FEW CARDS AT A TIME (Dec 26 2026 review): every post is
// a full training card now (photo, small photo, quote, words), so a long feed
// mounted at once held up the first screen. The first FEED_FIRST cards draw
// at once, then FEED_STEP more every FEED_STEP_MS until all are there.
export const FEED_FIRST = 6;
export const FEED_STEP = 6;
export const FEED_STEP_MS = 250;

export function nextShown(shown: number, total: number): number {
  return Math.min(total, shown + FEED_STEP);
}

export function useGrowing(total: number): number {
  const [shown, setShown] = useState(FEED_FIRST);
  useEffect(() => {
    if (shown >= total) return;
    const t = setTimeout(() => setShown((n) => nextShown(n, total)), FEED_STEP_MS);
    return () => clearTimeout(t);
  }, [shown, total]);
  return Math.min(shown, total);
}
