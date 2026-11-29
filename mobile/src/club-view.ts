import type { AppClubPage } from "@shared/app-contract";
import { perPlayerMinutes } from "@shared/club-matchups";

// The small rules behind the club screens' motion and numbers (Nov 29 2026:
// the Clubs tab and a club's page brought up to the walkthrough film,
// marketing/app-redesign/film). Pure, tested in tests/club-view.test.ts.
// Nothing here decides who may see anything: that stays on the server.

// The beats, in one place. The film pops each club in from 0.82 with an
// overshoot; it waits 0.75 s between cards, which is the film's pace, not a
// phone's: here a card follows the one before it by 80 ms.
export const CLUB_MOTION = {
  cardFrom: 0.82,
  cardStaggerMs: 80,
  cardMs: 460,
  // the club's picture settles from 1.12 to 1 over 2.6 s, as in the film
  heroZoomFrom: 1.12,
  heroZoomMs: 2600,
  crestFrom: 0.5,
  // the numbers count up over one second
  countMs: 1000,
  // the faces pop in 60 ms apart
  faceStaggerMs: 60,
  faceMs: 400,
  faceFrom: 0.5,
  // the training photos rise 24 points, 80 ms apart
  tileStaggerMs: 80,
  tileRise: 24,
  tileMs: 450,
  // the matchup's bar fills when the card comes into view
  barMs: 900,
  // how far into the screen a section has to come to count as seen
  seenMargin: 60,
} as const;

// A list that pops in one by one never makes the last one wait long: past
// `cap` items they all go at the cap's beat.
export function staggerMs(i: number, step: number, cap = 8): number {
  return Math.max(0, Math.min(i, cap)) * step;
}

// A number on its way from one value to the next: fast at first, settling
// on the number (the same curve as the posted moment's minutes). `k` is how
// far through, 0 to 1. Always the exact number at the end.
export function countBetween(from: number, to: number, k: number): number {
  const t = Math.max(0, Math.min(1, k));
  if (t >= 1) return to;
  return Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
}

// The three numbers on a club's page, every one of them real:
//   players     the club's members
//   this week   the club's training this week (the server's own minutes)
//   per player  this week's time split by the players. While a matchup is
//               on, it is the matchup's own number (its roster is the one
//               counted on Monday), so the page never shows two different
//               "per player" times.
export type ClubStats = { players: number; weekMinutes: number; perPlayer: number; record: boolean };
export function clubStats(p: Pick<AppClubPage, "membersCount" | "week" | "matchup">): ClubStats {
  const players = Math.max(0, p.membersCount);
  const weekMinutes = Math.max(0, p.week.minutes);
  const on = p.matchup && p.matchup.state === "on" && p.matchup.mine ? p.matchup.mine.minutes : null;
  return { players, weekMinutes, perPlayer: on ?? perPlayerMinutes(weekMinutes, players), record: p.week.record };
}

// The row of faces under the numbers: the first few members, overlapping,
// and "+N" for everyone else on the club. N counts real members only.
export const FACES_MAX = 8;
export function facesStack<T>(members: readonly T[], total: number, max = FACES_MAX): { shown: T[]; more: number } {
  const shown = members.slice(0, Math.max(0, max));
  return { shown, more: Math.max(0, Math.max(total, members.length) - shown.length) };
}

// The sections that have just come into view: their top is above the
// screen's bottom by the margin. Each is seen once and stays seen.
export function newlySeen(tops: ReadonlyMap<string, number>, bottom: number, already: ReadonlySet<string>, margin: number = CLUB_MOTION.seenMargin): string[] {
  const out: string[] = [];
  for (const [key, top] of tops) {
    if (!already.has(key) && top + margin <= bottom) out.push(key);
  }
  return out;
}

// How long a section waits before it moves. A section on screen when the
// page first draws keeps its place in the page's arrival (`lead`); one the
// player scrolls to later moves the moment it comes into view.
export const ARRIVAL_WINDOW_MS = 500;
export function leadFor(seenAt: number | undefined, firstAt: number | undefined, lead: number): number {
  if (seenAt === undefined || firstAt === undefined) return lead;
  return seenAt - firstAt <= ARRIVAL_WINDOW_MS ? lead : 0;
}

// The ring around a club's crest: gold only for a club a coach made (the
// coaches' own club in the film wears it), a quiet dark ring for any other.
export type CrestRing = "gold" | "plain";
export function crestRing(byCoach: boolean | undefined): CrestRing {
  return byCoach ? "gold" : "plain";
}

// The club's picture as the page scrolls: going up, the photo inside its
// frame falls behind at 0.42 of the page's speed (the gap it leaves is
// always in the part of the frame already scrolled away); a pull down past
// the top leans into the photo, up to 1.4 times. `height` is the frame's.
export const HERO_FOLLOW = 0.42;
export const HERO_PULL_MAX = 0.4;
export function heroScroll(y: number, height: number): { translateY: number; scale: number } {
  "worklet";
  if (!(height > 0)) return { translateY: 0, scale: 1 };
  if (y < 0) return { translateY: 0, scale: 1 + Math.min(HERO_PULL_MAX, -y / height) };
  return { translateY: Math.min(y, height) * HERO_FOLLOW, scale: 1 };
}
