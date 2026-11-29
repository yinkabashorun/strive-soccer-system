import { useEffect, useRef } from "react";
import { riseOrder } from "./social-view";

// OPENING THE APP TO YOUR FRIENDS' POSTS (Coach Yinka, Nov 29 2026: "the
// most important piece is the moment after you post or logging on to see a
// friend's post. think tiktok or instagram"). A post this phone has not
// shown yet rises into place and comes out of the dark, one after the
// other; a post already seen just sits there, so going between tabs never
// replays it. Kept for as long as the app is open: opening the app fresh
// is a fresh look at the feed.
const seen = new Set<string>();

export function useRiseOrder(ids: readonly string[]): ReadonlyMap<string, number> {
  const held = useRef<Map<string, number>>(new Map());
  held.current = riseOrder(ids, seen, held.current);
  const key = ids.join(",");
  useEffect(() => {
    for (const id of key.split(",")) if (id) seen.add(id);
  }, [key]);
  return held.current;
}
