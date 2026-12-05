import { SESSION_FALLBACK_MINUTES, landedLines, sessionMinutes, sessionsToBeat } from "@shared/standing";
import { raceShare, type Audience, type FeedKind } from "@shared/tracker";
import { squadClockLine, type Squad } from "@shared/squad-pass";
import { pickLine } from "@shared/voice";

// The small rules behind the social half's pictures (Nov 24 2026: Friends,
// Week and Clubs polished to the training loop's standard). Pure, tested
// in tests/logic.test.ts.

// How long a bar is drawn: this time against the most on the board. A
// player with any time at all gets a bar that can be seen; nobody with
// time is drawn as nothing.
export const BAR_MIN = 0.04;
export function barShare(minutes: number, top: number): number {
  if (!(minutes > 0) || !(top > 0)) return 0;
  return Math.min(1, Math.max(BAR_MIN, minutes / top));
}

// The two halves of a matchup's bar: this club's share of the two times
// per player. Level (or nothing trained yet) is half and half; a club
// with time is never drawn as nothing.
export function matchupSplit(mine: number, theirs: number): number {
  const total = Math.max(0, mine) + Math.max(0, theirs);
  if (!(total > 0)) return 0.5;
  return Math.min(0.94, Math.max(0.06, Math.max(0, mine) / total));
}

// A club's record as the two numbers a player says out loud: "4-1".
// Read from the plain line the server sends ("Weeks won: 3. Weeks lost:
// 1. Draws: 0."), so the long line stays the one source and what a screen
// reader says. Null when the line is not in that shape.
export function recordShort(line: string | null | undefined): string | null {
  const m = /won: (\d+)\. .*lost: (\d+)\. Draws: (\d+)\./.exec(line ?? "");
  if (!m) return null;
  return Number(m[3]) > 0 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[1]}-${m[2]}`;
}

// What "Send my link" hands the share sheet. The words carry the player's
// code to type in the app AND their link (lib/elite/free-door.ts
// friendShareText): a link alone opens the website, never the app. A
// server from before the words existed sends the link alone, as before.
export function inviteShare(p: { invite: string; inviteText?: string }): { message: string } | { url: string } {
  return p.inviteText ? { message: p.inviteText } : { url: p.invite };
}

// WHERE YOU STAND THIS WEEK: one line from the friends board, said at the
// top of Friends and over the board on Week. It says the one thing a
// player cares about (the owner, Nov 27 2026: "just say what they care
// about. you're 1 session away from beating (name)"):
//
//   "You're 1 session away from beating Nico."
//
// A SESSION IS THE PLAYER'S OWN: the length of one training day in the
// plan they set (4 days and a 4 hour target is a 1 hour session), or one
// hour for a player with no days picked yet. So the line is a promise the
// app can keep: train one of your own sessions on the clock, and you pass
// that friend if that friend does not train in the meantime. The friend
// named is always the NEXT one up, the closest one to beat.
//
// Among friends only, from training that counts on the board. It never
// says what anyone has not done: a friend is only ever named with time on
// the board. Null with no friends on the board, or when nobody has trained.
export type StandRow = { me: boolean; name: string; minutes: number };
export type Standing = { strong: string; rest: string | null };

// What a session is and how many beat a friend: one rule for this line and
// for the server's "Nico just passed you" notification
// (lib/elite/standing.ts, imported at the top of this file).
export { SESSION_FALLBACK_MINUTES, sessionMinutes, sessionsToBeat };

const firstOf = (name: string): string => name.trim().split(/\s+/)[0] || "A friend";
const span = (m: number): string => {
  const r = Math.max(1, Math.round(m));
  if (r < 60) return `${r}m`;
  return r % 60 ? `${Math.floor(r / 60)}h ${r % 60}m` : `${Math.floor(r / 60)}h`;
};

export function standingLine(board: readonly StandRow[], perDay?: number | null): Standing | null {
  const me = board.find((r) => r.me);
  const others = board.filter((r) => !r.me);
  if (!me || others.length === 0) return null;
  const trained = others.filter((r) => r.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  if (trained.length === 0 && !(me.minutes > 0)) return null;
  const above = trained.filter((r) => r.minutes > me.minutes);
  if (above.length > 0) {
    // the closest friend to beat, and how many of the player's own sessions it takes
    const next = above[above.length - 1];
    const n = sessionsToBeat(next.minutes - me.minutes, sessionMinutes(perDay));
    return { strong: `You're ${n} ${n === 1 ? "session" : "sessions"} away from beating ${firstOf(next.name)}`, rest: null };
  }
  const level = trained.find((r) => r.minutes === me.minutes);
  if (level) return { strong: `You and ${firstOf(level.name)} are tied`, rest: "Your next session puts you in front." };
  const chaser = trained[0];
  return {
    strong: others.length === 1 ? `You're beating ${firstOf(others[0].name)} this week` : "You're beating all your friends this week",
    rest: chaser ? `${firstOf(chaser.name)} is ${span(me.minutes - chaser.minutes)} from catching you.` : null,
  };
}

export function standingSaid(s: Standing): string {
  return s.rest ? `${s.strong}. ${s.rest}` : `${s.strong}.`;
}

// THE PAYOFF: the friend a player just passed. Between two reads of the
// board, a friend who was in front and is now behind, while the player's
// own time went up (so it is the player's training that did it, never a
// friend's deleted post). The one passed last (the highest) is named.
export function passedFriend(before: readonly StandRow[] | null | undefined, after: readonly StandRow[]): string | null {
  const was = before?.find((r) => r.me);
  const now = after.find((r) => r.me);
  if (!before || !was || !now || !(now.minutes > was.minutes)) return null;
  const passed = after
    .filter((r) => !r.me && r.minutes > 0 && r.minutes < now.minutes)
    .filter((r) => {
      const then = before.find((b) => !b.me && b.name === r.name);
      return then !== undefined && then.minutes > was.minutes;
    })
    .sort((a, b) => b.minutes - a.minutes);
  return passed[0] ? firstOf(passed[0].name) : null;
}

// RIGHT AFTER YOUR OWN TRAINING LANDS (the voice guide, moment 2): between
// two reads of the board, the player's own time went up, so a gold line
// says so. A friend passed is named; otherwise one of three lines, with the
// minutes the training added. Held still by the seed (the day and the new
// total), so a redraw never swaps it. Null when the player's time did not go
// up (the first read included).
export { landedLines };
export function landedLine(before: readonly StandRow[] | null | undefined, after: readonly StandRow[], day: string): string | null {
  const was = before?.find((r) => r.me);
  const now = after.find((r) => r.me);
  if (!before || !was || !now || !(now.minutes > was.minutes)) return null;
  const who = passedFriend(before, after);
  if (who) return `You just passed ${who}.`;
  return pickLine(landedLines(now.minutes - was.minutes), `landed:${day}:${now.minutes}`);
}

// THE MOMENT A POST GOES UP (src/PostedMoment.tsx; Coach Yinka, Nov 28 2026:
// "animations after posting and noises to actually make the vibe feel like
// the video"). What the screen shows, worked out here so it is tested:
//
//   added    the minutes this post put on the week. A timed post adds its
//            minutes; a finished session's photo adds none (the session's
//            time was on the week the moment the session ended).
//   from/to  the player's week ring, before this post and with it: gold
//            against the friend with the most time on the board, full on
//            top of it, never against the target (Nov 29 2026)
//   line     "You just passed Nico." when the board shows a friend passed;
//            else one of the three landed lines with the minutes; a session's
//            photo gets the one that claims no new minutes
//   passed   a friend was passed (the brighter sound)
//   friends  how many friends trained today, when any did: their training
//            is what posting opens
//
// Every number is the server's own (the post's minutes as it counted them,
// the week and the board read back after the post): nothing is estimated.
export type PostedView = { added: number; from: number; to: number; line: string; passed: boolean; friends: string | null };
export function postedView(o: {
  minutes: number;
  counted: boolean;
  before: readonly StandRow[] | null | undefined;
  after: readonly StandRow[] | null | undefined;
  weekMinutes: number;
  friendsToday: number;
  day: string;
}): PostedView {
  const minutes = Math.max(0, Math.round(o.minutes));
  const added = o.counted ? minutes : 0;
  const who = o.counted && o.after ? passedFriend(o.before, o.after) : null;
  const line = who
    ? `You just passed ${who}.`
    : o.counted
      ? pickLine(landedLines(minutes), `landed:${o.day}:${Math.round(o.weekMinutes)}`)
      : landedLines(minutes)[1];
  const n = Math.max(0, Math.floor(o.friendsToday));
  return {
    added,
    from: raceShare(o.weekMinutes - added, o.before ?? o.after),
    to: raceShare(o.weekMinutes, o.after),
    line,
    passed: who !== null,
    friends: n === 0 ? null : `${n === 1 ? "1 friend" : `${n} friends`} trained today. See who put in work.`,
  };
}

// The minutes counting up: fast at first, settling on the number. `k` is how
// far through the count we are, 0 to 1. Always the whole number at the end.
export function countAt(total: number, k: number): number {
  const t = Math.max(0, Math.min(1, k));
  return Math.round(Math.max(0, total) * (1 - Math.pow(1 - t, 3)));
}

// The moment's clock, in milliseconds from when it opens. One place, so the
// sound, the haptic and the picture land together.
export const POSTED_BEATS = { count: 250, countFor: 1100, line: 1350, friends: 1850, done: 3200, doneStill: 2400 } as const;

// ---- The feed's props and the posts rising in (Nov 29 2026) -----------

// Two taps this close together on a friend's photo are a double tap.
export const DOUBLE_TAP_MS = 300;

// Under your own post: what your friends gave it.
// `alone`: no friends yet, so nobody else sees the post; it never says
// friends can see it (build 13 said so to a player with no friends).
// Under your own post: who can see it now (by who it is for, and whether
// you have friends and clubs to see it), then the props once they come.
export function ownPropsLine(count: number, alone = false, audience: Audience = "all", clubs = false): string {
  if (count > 0) return count === 1 ? "Props from 1 friend" : `Props from ${count} friends`;
  const friends = audience !== "clubs" && !alone;
  const club = audience !== "friends" && clubs;
  if (friends && club) return "Your friends and your clubs can see it now.";
  if (friends) return "Your friends can see it now.";
  if (club) return "Your clubs can see it now.";
  return audience === "clubs" ? "Join a club to share your training." : "Add a friend to share your training.";
}

// THE TWO FEEDS (Nov 30 2026): what the phone kept as the last feed chosen,
// read back strictly; anything else is Friends.
export function cleanFeedTab(raw: unknown): FeedKind {
  return raw === "clubs" ? "clubs" : "friends";
}

// After a post the player lands on the feed it is in: Clubs only lands on
// Clubs, anything else on Friends.
export function landingTab(audience: Audience): FeedKind {
  return audience === "clubs" ? "clubs" : "friends";
}

// THE QUIETER INVITE (Nov 30 2026: no new screen, nothing pops up).
//
// With one or two friends the squad card is one row under the feed, not a
// card: "Get 4 more friends to join" with Send my link. Null when the full card
// is the right one (no friends yet, three or more friends, an earned month
// waiting or running, or nothing left to earn). With five places now (Dec 1
// 2026) a player with one or two friends still has places open.
export function squadRow(squad: Squad | null | undefined, friendCount: number, now: number = Date.now()): string | null {
  if (!squad || friendCount < 1 || friendCount > 2) return null;
  if (squad.ready > 0 || squad.runningUntil || !squad.canEarnMore) return null;
  // the level's own number when the server sends it (Dec 5 2026), else the
  // places on the card
  const open = squad.need ? squad.need - (squad.got ?? 0) : squad.slots.filter((s) => s.state !== "trained").length;
  if (open <= 0) return null;
  const more = open === 1 ? "1 more friend" : `${open} more friends`;
  // a round is running: the deadline is in the row too (Dec 1 2026)
  const clock = squadClockLine(squad.endsAt, now);
  return clock ? `Get ${more} · ${clock}` : `Get ${more} in 24 hours`;
}

// Right after a player's FIRST post: one quiet line under it, shown once
// ever on this phone. `ownPosts`: the player's own posts in the feed.
export const FIRST_POST_INVITE = "Show your squad.";
export const FIRST_POST_INVITE_LINK = "Send my link.";
export function firstPostInvite(i: { justPosted: boolean; seen: boolean; ownPosts: number }): boolean {
  return i.justPosted && !i.seen && i.ownPosts === 1;
}

// Props on a post as the screen shows them (src/use-props.ts).
export type PropsState = { count: number; on: boolean };

// The count after props are given or taken back: it moves by one only when
// the state really changes, and never goes under zero.
export function nextProps(s: PropsState, on: boolean): PropsState {
  if (s.on === on) return s;
  return { count: Math.max(0, s.count + (on ? 1 : -1)), on };
}

// The order a post rises in when the feed opens (src/seen-posts.ts), by id:
// 0 for the first post this phone has not shown yet, 1 for the next, up to
// RISE_MAX. A post already seen has no order, so it stands still. `held`
// is what this screen already gave out, so an order never changes once
// given.
export const RISE_MAX = 5;
export function riseOrder(ids: readonly string[], already: ReadonlySet<string>, held: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map(held);
  let k = held.size;
  for (const id of ids) {
    if (already.has(id) || out.has(id)) continue;
    out.set(id, Math.min(k++, RISE_MAX));
  }
  return out;
}

