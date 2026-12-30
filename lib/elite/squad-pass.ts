// BRING YOUR SQUAD (Nov 24 2026, Coach Yinka: "take deep thought on the
// best referral loops we can implement and do exactly that").
//
// The players are 13 to 21 and most cannot pay for themselves. So the
// strongest loop lets a player pay with what they do have, friends:
//
//   5 friends who join with your link inside 24 hours = a month of Strive
//   Pro, no card; then 10 for 2 months, then 20 for 3 (Dec 5 2026).
//
// FIVE, Coach Yinka Dec 1 2026 ("if you get 5 friends to sign up you get a
// month free of strive pro"; it was three). A friend still counts on their
// first training post, not on sign-up alone: with email confirmation dark
// anyone could make five accounts in two minutes, and a month of Strive
// Pro is worth $49 to a new member. One constant changes the rule.
//
// Why this shape:
//   - a teammate counts only once they TRAIN (a photo post), not when they
//     sign up. A made-up account earns nothing, and the player has a reason
//     to get each teammate to their first post, which is the moment the
//     free app starts working for the teammate too.
//   - the reward is the paid product itself. A month of weeks built around
//     them is what makes a player (and the parent watching) want to keep it.
//   - it can be earned again: every round of five in five days is another
//     month, six at most.
//   - when an earned month ends the account is a free account again, with
//     its log, friends and clubs untouched (lib/elite/member-gate.ts).
//
// The second loop sits beside it: "Send to a parent" (lib/elite/
// parent-link.ts), because the player is not the one who pays.
//
// Pure: no database here. The numbers are Coach Yinka's to change, one
// constant each. Tested in tests/squad-pass.test.ts.
import { TIER_LABEL } from "./tiers";

// The paid membership's name, from the one pure place that names each
// membership (pro.ts holds the same word but reaches Stripe, which the
// phone must not load; a test holds the two equal).
const PRO_PRODUCT_NAME = TIER_LABEL.pro;

// The first level's size, kept for anything that still names "five".
export const TEAMMATES_PER_PASS = 5;

// DROPPED Dec 26 2026 (Coach Yinka: "just drop that part the whole friends =
// strive pro thing just drop it"). Off: no friend is counted, no round or
// reminder is sent, and the card is gone. A month earned before this stays
// on the account and can still be started (squadCard). Everything below
// stays as written, so switching it back on is this one line.
export const SQUAD_REWARD_ON = false;

// The card a player sees, with the reward switched off: only an earned
// month still waiting to be started, with nothing to earn on it. Null
// otherwise, so no screen shows the offer.
export function squadCard(squad: Squad | null | undefined): Squad | undefined {
  if (!squad) return undefined;
  if (SQUAD_REWARD_ON) return squad;
  if (squad.ready <= 0) return undefined;
  return { ...squad, slots: [], canEarnMore: false, endsAt: null, waiting: null, got: 0 };
}
export const PASS_DAYS = 30;
// An account can earn this many months in all (1 + 2 + 3, the three levels).
export const PASS_MAX = 6;

// 24 HOURS, AND LEVELS THAT GET BIGGER (Coach Yinka, Dec 5 2026: "give them
// 24 hours to invite 5 friends to sign up? Then have a sequence of these
// like how acorns does"; his picks: a friend counts on SIGN-UP, and the
// challenges are LEVELS THAT GET BIGGER). Replaces "5 friends in 5 days"
// (Dec 1) and the count on a first timed training (Nov 24).
//
// A ROUND opens the moment a player's first friend counts and closes 24
// hours later to the minute. Reach the level's number inside it and the
// level's months are earned, the round closes there, and the NEXT round is
// the next level. Short when the time is up: those friends are used, the
// level stays, and the next friend who counts opens a fresh 24 hours. A
// friend counts once, ever.
//
// A FRIEND COUNTS once they join with the player's link AND add a profile
// photo (the photo is asked of every new account during sign-up), so a
// throwaway account typed in ten seconds counts for nothing.
//
// Everything is worked out from when each friend counted, so the rule needs
// no column of its own and can never drift.
export const SQUAD_HOURS = 24;
export const SQUAD_LEVELS: readonly { need: number; months: number }[] = [
  { need: 5, months: 1 },
  { need: 10, months: 2 },
  { need: 20, months: 3 },
];
const HOUR_MS = 60 * 60 * 1000;

export function levelAt(index: number): { level: number; need: number; months: number } | null {
  const l = SQUAD_LEVELS[index];
  return l ? { level: index + 1, need: l.need, months: l.months } : null;
}

export type SquadCount = { person: SquadPerson; at: string };
export type SquadRound = { start: number; end: number; people: SquadPerson[]; earned: boolean; level: number; need: number; months: number };

export function squadRounds(counts: readonly SquadCount[]): SquadRound[] {
  const sorted = counts
    .map((c) => ({ person: c.person, t: new Date(c.at).getTime() }))
    .filter((c) => Number.isFinite(c.t))
    .sort((a, b) => a.t - b.t);
  const rounds: SquadRound[] = [];
  let index = 0; // the level the next round plays
  for (const c of sorted) {
    const cur = rounds[rounds.length - 1];
    if (cur && !cur.earned && c.t < cur.end) {
      cur.people.push(c.person);
      if (cur.people.length >= cur.need) {
        cur.earned = true;
        index++;
      }
      continue;
    }
    const lv = levelAt(index);
    if (!lv) break; // every level earned
    const round: SquadRound = { start: c.t, end: c.t + SQUAD_HOURS * HOUR_MS, people: [c.person], earned: lv.need <= 1, ...lv };
    if (round.earned) index++;
    rounds.push(round);
  }
  return rounds;
}

// Months earned: each level's months, for every level reached in time.
export function monthsEarned(rounds: readonly SquadRound[]): number {
  return Math.min(PASS_MAX, rounds.filter((r) => r.earned).reduce((n, r) => n + r.months, 0));
}

// The level the player is on now (the next one to play), or null once every
// level is earned.
export function currentLevel(rounds: readonly SquadRound[]): { level: number; need: number; months: number } | null {
  return levelAt(rounds.filter((r) => r.earned).length);
}

// Where the player stands right now:
//   "open"    a round is running: who counted and when it ends
//   "missed"  the last round ran out short: how many it got
//   "idle"    nothing running (no friend yet, or the last round earned)
export type SquadStanding =
  | { kind: "idle" }
  | { kind: "open"; people: SquadPerson[]; endsAt: string; need: number }
  | { kind: "missed"; got: number; need: number };

export function squadStanding(rounds: readonly SquadRound[], now: number): SquadStanding {
  const last = rounds[rounds.length - 1];
  if (!last || last.earned) return { kind: "idle" };
  if (now < last.end) return { kind: "open", people: last.people, endsAt: new Date(last.end).toISOString(), need: last.need };
  return { kind: "missed", got: last.people.length, need: last.need };
}

// THE ONE REMINDER: once 3 hours or less are left on a round still short
// (Dec 5 2026, 24 hours: the start push and this one, nothing else, so it
// is never spammy). The stored stage keeps its name "last" (097).
export const SQUAD_REMIND_LAST_HOURS = 3;
export function squadReminderStage(endsAt: string, now: number): "last" | null {
  const left = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(left) || left <= 0) return null;
  return left <= SQUAD_REMIND_LAST_HOURS * HOUR_MS ? "last" : null;
}

// The live countdown on a running round: "2 days 4 hours left", then
// "5 hours left", then "12 minutes left". Null once the time is up.
export function squadClockLine(endsAt: string | null | undefined, now: number): string | null {
  const end = endsAt ? new Date(endsAt).getTime() : NaN;
  if (!Number.isFinite(end) || end <= now) return null;
  const minutes = Math.ceil((end - now) / 60000);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} left`;
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  const days = `${d} ${d === 1 ? "day" : "days"}`;
  return h ? `${days} ${h} ${h === 1 ? "hour" : "hours"} left` : `${days} left`;
}

export type SquadPerson = { id: string; name: string };
export type SquadSlot = { state: "trained" | "joined" | "open"; name: string | null };

// The places drawn on the card: one per friend the level needs, never more
// than five (a build from before the levels draws every place in one row,
// so a bigger level is shown on the card as "3 of 10" and, from build 25 on,
// as a bar). Friends who counted in the running round first, then friends
// who joined and have not added a photo, then the open places.
export const SQUAD_SLOTS_MAX = 5;
export function squadSlots(trained: readonly SquadPerson[], joined: readonly SquadPerson[], need: number = TEAMMATES_PER_PASS): SquadSlot[] {
  const size = Math.min(need, SQUAD_SLOTS_MAX);
  const slots: SquadSlot[] = trained.slice(0, size).map((p) => ({ state: "trained", name: p.name }));
  for (const p of joined) {
    if (slots.length >= size) break;
    slots.push({ state: "joined", name: p.name });
  }
  while (slots.length < size) slots.push({ state: "open", name: null });
  return slots;
}

// When a month that is started now runs to. One already running is carried
// on from its end, never cut short.
export function passEndsAt(now: Date, runningUntil: Date | null): Date {
  const from = runningUntil && runningUntil.getTime() > now.getTime() ? runningUntil : now;
  return new Date(from.getTime() + PASS_DAYS * 24 * 60 * 60 * 1000);
}

export type Squad = {
  slots: SquadSlot[];
  // the level being played (1, 2, 3), the friends it needs and how many
  // counted in the running round, for the bar on a level bigger than five
  // (Dec 5 2026); null once every level is earned
  level?: number | null;
  need?: number | null;
  got?: number;
  // months earned and not started yet
  ready: number;
  // an earned month that is running: the day it runs to, as words
  runningUntil: string | null;
  // the whole days left of a running earned month (the countdown), or null
  daysLeft?: number | null;
  // the 24 hours of a running round end at this instant (ISO), for the live
  // countdown; null when no round is running
  endsAt?: string | null;
  title: string;
  body: string;
  // the line under the places when a friend joined and has not added a photo
  waiting: string | null;
  // false once every month an account can earn has been earned
  canEarnMore: boolean;
  // the button that uses an earned month: "Start my month" for a free
  // player, "Make my next month free" for a player who pays by card
  start: string;
  // one line for a player who pays: their next month is free
  note: string | null;
};

const monthsWord = (n: number) => (n === 1 ? "a month" : `${n} months`);
const levelLead = (level: number) => (level > 1 ? `Level ${level}: get` : "Get");

// "Get 5 friends to join in 24 hours. Get a month of Strive Elite free."
// "Level 2: get 10 friends to join in 24 hours. Get 2 months of Strive Elite free."
export function squadTitle(i: { level: number; need: number; months: number; paying: boolean }): string {
  const prize = i.paying
    ? i.months === 1
      ? "Your next month is free."
      : `Your next ${i.months} months are free.`
    : `Get ${monthsWord(i.months)} of ${PRO_PRODUCT_NAME} free.`;
  return `${levelLead(i.level)} ${i.need} friends to join in ${SQUAD_HOURS} hours. ${prize}`;
}

export const SQUAD_TITLE = squadTitle({ level: 1, need: TEAMMATES_PER_PASS, months: 1, paying: false });
export const SQUAD_PAID_TITLE = squadTitle({ level: 1, need: TEAMMATES_PER_PASS, months: 1, paying: true });
export const SQUAD_BODY = `A friend counts after joining with your link and adding a profile photo. Your ${SQUAD_HOURS} hours start when your first friend joins.`;
// a round is running: where it stands and when it ends, in words a build
// without the live countdown still shows
export function squadOpenBody(got: number, endsWords: string, need: number = TEAMMATES_PER_PASS): string {
  return `${got} of ${need} so far. Your ${SQUAD_HOURS} hours end ${endsWords}.`;
}
// the last round ran out short
export function squadMissedBody(got: number, need: number = TEAMMATES_PER_PASS): string {
  return `Time ran out at ${got} of ${need}. Your next ${SQUAD_HOURS} hours start when your next friend joins.`;
}
export function squadReadyTitle(ready: number): string {
  return ready === 1 ? `You earned a month of ${PRO_PRODUCT_NAME}.` : `You have ${ready} months of ${PRO_PRODUCT_NAME} ready.`;
}
export const SQUAD_READY_TITLE = squadReadyTitle(1);
export const SQUAD_READY_BODY = `Your friends joined in time. Start it when you're ready: your weeks are built around you for ${PASS_DAYS} days. No card.`;
export const SQUAD_READY_MANY_BODY = `Your friends joined in time. Start one month at a time: each one builds your weeks around you for ${PASS_DAYS} days. No card.`;
export const SQUAD_DONE_TITLE = "Every level done.";
export const SQUAD_DONE_BODY = `You earned all ${PASS_MAX} months of ${PRO_PRODUCT_NAME}. Every friend you bring still makes your friends board and your club stronger.`;
export const SQUAD_START = "Start my month";
export const SQUAD_SEND = "Send my link";
export const SQUAD_NOT_READY = "There is no earned month to start yet.";
export const SQUAD_ALREADY_MEMBER = `You already have ${PRO_PRODUCT_NAME}. Your earned month is kept for later.`;
export const SQUAD_FAILED = "We could not start your month. Try again in a minute.";

// A PLAYER WHO ALREADY PAYS (Coach Yinka, Nov 26 2026: "a paying member
// should get their next month free"). The friends who join make their NEXT
// MONTHS FREE: each month's price is put on their account as a credit and
// their next charge is nothing (lib/elite/pro-server.ts creditNextMonth).
export const SQUAD_PAID_READY_TITLE = "You earned a free month.";
export const SQUAD_PAID_READY_BODY = `Your friends joined in time. Tap below and your next month of ${PRO_PRODUCT_NAME} costs nothing.`;
export const SQUAD_PAID_START = "Make my next month free";
export const SQUAD_PAID_NOTE = `Your next month of ${PRO_PRODUCT_NAME} is free.`;
// a paid membership that is set to stop: the month waits, and starts the
// usual way once the paid one has ended
export const SQUAD_KEPT_UNTIL_END = `Your earned month is kept. Start it when your paid month of ${PRO_PRODUCT_NAME} ends.`;
// how long the "next month is free" line stays after the tap: one billing
// month, by which time the free charge has gone through
export const PAID_NOTE_DAYS = 31;

// WHAT FRIENDS EARN, by who the player is. One rule, so the card can never
// promise a player something they cannot use:
//   "month"            a free player, or one on an earned month: months of
//                      Strive Elite, started with a tap
//   "next_month_free"  pays for Strive Elite by card: their next months free
//   "none"             already has the app with nothing to pay (lifetime
//                      access, or a membership the coaches switched on)
export type SquadPrize = "month" | "next_month_free" | "none";

export function squadPrize(i: { memberOn: boolean; earnedMonthRunning: boolean; paysByCard: boolean }): SquadPrize {
  if (!i.memberOn || i.earnedMonthRunning) return "month";
  return i.paysByCard ? "next_month_free" : "none";
}

export const SQUAD_NO_PRIZE_TITLE = "Bring your friends.";
export const SQUAD_NO_PRIZE_BODY = "Every friend who joins makes your friends board and your club stronger.";

export function paidNote(creditedAt: readonly (string | null | undefined)[], now: Date): string | null {
  const recent = creditedAt.some((at) => {
    const t = at ? new Date(at).getTime() : NaN;
    return Number.isFinite(t) && now.getTime() - t < PAID_NOTE_DAYS * 24 * 60 * 60 * 1000;
  });
  return recent ? SQUAD_PAID_NOTE : null;
}

export function waitingLine(joined: readonly SquadPerson[]): string | null {
  if (joined.length === 0) return null;
  const first = joined[0].name;
  if (joined.length === 1) return `${first} joined. ${first} counts after adding a profile photo.`;
  return `${first} and ${joined.length - 1} more joined. Each friend counts after adding a profile photo.`;
}

export function runningLine(until: string): string {
  return `Your earned month of ${PRO_PRODUCT_NAME} runs until ${until}.`;
}

// THE COUNTDOWN on a running earned month (Coach Yinka Dec 1 2026: "maybe a
// countdown on the month"). Whole days left, rounded up, so the last day
// reads "1 day left" until the hour the month ends.
export function daysLeftOf(endsAt: string | null | undefined, now: number): number | null {
  const t = endsAt ? new Date(endsAt).getTime() : NaN;
  if (!Number.isFinite(t) || t <= now) return null;
  return Math.max(1, Math.ceil((t - now) / (24 * 60 * 60 * 1000)));
}

// "Free month of Strive Elite · 12 days left", on Train and on the squad card
export function countdownLine(daysLeft: number): string {
  return `Free month of ${PRO_PRODUCT_NAME} · ${daysLeft === 1 ? "1 day" : `${daysLeft} days`} left`;
}

export function buildSquad(i: {
  // the friends who counted in the round that is running (none when no
  // round is running)
  trained: readonly SquadPerson[];
  joined: readonly SquadPerson[];
  // the level being played; level 1 when left out, null once all are done
  level?: { level: number; need: number; months: number } | null;
  // the running round: when it ends, as an instant and in words
  endsAt?: string | null;
  endsWords?: string | null;
  // the last round ran out short at this many friends
  missed?: number | null;
  // months earned so far; the months held when left out
  earnedMonths?: number;
  passes: readonly { started: boolean; running: boolean }[];
  runningUntil: string | null;
  daysLeft?: number | null;
  // what the friends earn this player (squadPrize); a free player's month
  // when left out
  prize?: SquadPrize;
  // the "next month is free" line (paidNote), for a player who pays
  note?: string | null;
}): Squad {
  const prize = i.prize ?? "month";
  const level = i.level === undefined ? levelAt(0) : i.level;
  const need = level?.need ?? TEAMMATES_PER_PASS;
  const earnedMonths = i.earnedMonths ?? i.passes.length;
  const canEarnMore = Boolean(level) && earnedMonths < PASS_MAX;
  const open = Boolean(i.endsAt) && canEarnMore;
  const waitBody = open
    ? squadOpenBody(i.trained.length, i.endsWords ?? "soon", need)
    : i.missed
      ? squadMissedBody(i.missed, need)
      : SQUAD_BODY;
  const paying = prize === "next_month_free";
  // with nothing to give, nothing is "ready": an earned month is kept on
  // the account and the card only shows who has joined
  const ready = prize === "none" ? 0 : i.passes.filter((p) => !p.started).length;
  const progress = { level: level?.level ?? null, need: level ? need : null, got: open ? i.trained.length : 0 };
  if (prize === "none") {
    return {
      slots: squadSlots(i.trained, i.joined, need),
      ...progress,
      ready,
      runningUntil: null,
      endsAt: null,
      title: SQUAD_NO_PRIZE_TITLE,
      body: SQUAD_NO_PRIZE_BODY,
      waiting: waitingLine(i.joined),
      canEarnMore: true,
      start: SQUAD_START,
      note: null,
    };
  }
  const playing = level ? squadTitle({ ...level, paying }) : SQUAD_DONE_TITLE;
  return {
    slots: squadSlots(open ? i.trained : [], i.joined, need),
    ...progress,
    ready,
    runningUntil: i.runningUntil,
    daysLeft: i.runningUntil ? (i.daysLeft ?? null) : null,
    endsAt: ready > 0 || !open ? null : (i.endsAt ?? null),
    title: ready > 0 ? (paying ? SQUAD_PAID_READY_TITLE : squadReadyTitle(ready)) : playing,
    body:
      ready > 0
        ? paying
          ? SQUAD_PAID_READY_BODY
          : ready > 1
            ? SQUAD_READY_MANY_BODY
            : SQUAD_READY_BODY
        : canEarnMore
          ? waitBody
          : SQUAD_DONE_BODY,
    waiting: canEarnMore ? waitingLine(i.joined) : null,
    canEarnMore,
    start: paying ? SQUAD_PAID_START : SQUAD_START,
    note: paying ? (i.note ?? null) : null,
  };
}
