// A POST JUST WENT UP, and the player is being taken to the Friends feed to
// see it (Coach Yinka, Nov 28 2026: "When I post it should take me directly
// to the friends feed where I see my post").
//
// The post screen leaves this note; the Friends tab takes it once when it
// comes into view: it scrolls to the top, where the player's own post is,
// and lets the feed open with a little life (app/(free)/friends.tsx). Held
// in memory only, and only for a short while: an old note never replays.
const FRESH_MS = 20_000;

let postedAt: number | null = null;

export function markPosted(now = Date.now()): void {
  postedAt = now;
}

// True once, for a post that went up moments ago.
export function takePosted(now = Date.now()): boolean {
  const at = postedAt;
  postedAt = null;
  return at !== null && now - at >= 0 && now - at <= FRESH_MS;
}
