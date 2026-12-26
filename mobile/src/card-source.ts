import type { Href, useRouter } from "expo-router";
import type { Corner, Lead } from "@shared/photo-corner";
import type { QuoteStyle } from "@shared/card-look";
import type { AppFreeFeed, AppOpenCard } from "@shared/app-contract";
import type { Kind } from "@shared/tracker";
import { queryClient } from "./api/queryClient";
import { freeKeys } from "./api/free";
import { MEDIA_BASE } from "./config";

// WHICH POST THE TRAINING CARD IS MADE FROM (app/card.tsx). The card screen
// is opened with what it needs held here, in memory, not in the screen's
// address: a photo just taken is a data URI or a file on this phone, far
// too big for a route, and never something to leave in the router's
// history.
//
//   key     the post, for "saved to Photos once per version"
//   photo   the photo itself: the finish photo just taken (a data URI), the
//           camera's file, or the post's signed link from the server
//   day     the entry's day, YYYY-MM-DD
//   minutes the entry's own minutes, as the server counted them
// A NEW post's card is not made here: it is made, saved and shared from the
// post screen itself the moment the post is up (app/post.tsx,
// src/card-share.ts). This is "Make my card" on a post already on the feed.
//   startPhoto the photo that started the clock, when there is one: it sits
//           small on the card and a tap swaps it with the big one
//   corner, lead  where the small photo sat and which photo was big on the post (115)
//   quoteId, quoteStyle  the quote the post carried and where it sat (115)
export type CardSource = {
  key: string;
  photo: string;
  startPhoto?: string | null;
  day: string;
  minutes: number;
  kind: Kind;
  note: string | null;
  corner?: Corner;
  lead?: Lead;
  quoteId?: string | null;
  quoteStyle?: QuoteStyle | null;
};

let source: CardSource | null = null;

export function cardSource(): CardSource | null {
  return source;
}

export function forgetCardSource(): void {
  source = null;
}

type Nav = Pick<ReturnType<typeof useRouter>, "push">;

// Opened over the screen that was showing.
export function openCard(router: Nav, next: CardSource): void {
  source = next;
  router.push("/card" as Href);
}

// "Make my card" on one of your own posts in the feed.
export function cardFromFeed(
  card: Pick<AppOpenCard, "id" | "photoUrl" | "startPhotoUrl" | "day" | "minutes" | "kind" | "caption" | "corner" | "lead" | "quoteId" | "quoteStyle">
): CardSource {
  return {
    key: `post:${card.id}`,
    photo: card.photoUrl,
    startPhoto: card.startPhotoUrl ?? null,
    day: card.day,
    minutes: card.minutes,
    kind: card.kind,
    note: card.caption ?? null,
    corner: card.corner,
    lead: card.lead,
    quoteId: card.quoteId ?? null,
    quoteStyle: card.quoteStyle ?? null,
  };
}

// "Make my card" on one of your own photos on You. A profile's grid carries
// no line, so the line is read from the feed when the post is in it.
export function cardFromProfile(post: { id: string; day: string; minutes: number; kind: Kind; photoUrl: string }): CardSource {
  const feed = queryClient.getQueryData<AppFreeFeed>(freeKeys.feed);
  const same = feed?.cards.find((c): c is AppOpenCard => c.state === "open" && c.mine && c.id === post.id);
  return { key: `post:${post.id}`, photo: post.photoUrl, startPhoto: same?.startPhotoUrl ?? null, day: post.day, minutes: post.minutes, kind: post.kind, note: same?.caption ?? null, corner: same?.corner, lead: same?.lead, quoteId: same?.quoteId ?? null, quoteStyle: same?.quoteStyle ?? null };
}

// A finished session's photo was just posted: its time is the session's,
// written by the server, so it is read back from the feed once the post is
// in it. Null when it is not (no card is made then; nothing else about the
// post changes).
export function sessionPostFrom(feed: AppFreeFeed | undefined, postId: string | null | undefined): { id: string; day: string; minutes: number; kind: Kind } | null {
  if (!feed || !postId) return null;
  const c = feed.cards.find((x): x is AppOpenCard => x.state === "open" && x.mine && x.id === postId);
  if (!c || !(c.minutes > 0)) return null;
  return { id: c.id, day: c.day, minutes: c.minutes, kind: c.kind };
}

// The example build (the simulator, the browser preview) opens the card on
// its own, from a still that is already one of ours.
export function exampleCardSource(day: string): CardSource {
  return {
    key: "example",
    photo: `${MEDIA_BASE}/drills/posters/weak-foot-tap-pull-push.jpg`,
    startPhoto: `${MEDIA_BASE}/drills/posters/two-touch-ball-mastery-v1.jpg`,
    day,
    minutes: 45,
    kind: "training",
    note: "Weak foot only.",
  };
}
