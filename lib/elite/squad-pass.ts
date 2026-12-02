// BRING YOUR SQUAD (Nov 24 2026, Coach Yinka: "take deep thought on the
// best referral loops we can implement and do exactly that").
//
// The players are 13 to 21 and most cannot pay for themselves. So the
// strongest loop lets a player pay with what they do have, friends:
//
//   5 friends who join with your link and post their first training, all
//   inside 5 days = a month of Strive Pro, no card.
//
// FIVE, Coach Yinka Dec 1 2026 ("if you get 5 friends to sign up you get a
// month free of strive pro"; it was three). A friend still counts on their
// first training post, not on sign-up alone: with email confirmation dark
// anyone could make five accounts in two minutes, and a month of Strive
// Pro is worth $29. One constant changes the rule.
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

export const TEAMMATES_PER_PASS = 5;
export const PASS_DAYS = 30;
// An account can earn this many months in all (30 friends who train).
export const PASS_MAX = 6;

// FIVE FRIENDS IN FIVE DAYS, A FIRM DEADLINE (Coach Yinka, Dec 1 2026: "I
// think 5 friends in 5 days. and make it firm deadline").
//
// A ROUND opens the moment a player's first friend counts (posts a first
// training) and closes 5 days later to the minute. Five friends counted
// inside it earn the month, and the round closes there. Fewer than five
// when the time is up: the round is over, those friends are used, and the
// NEXT friend who counts opens a new 5 days. A friend counts once, ever, so
// a friend who posts after the deadline opens the next round, never the
// old one. Everything is worked out from when each friend counted, so the
// rule needs no column of its own and can never drift.
export const SQUAD_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SquadCount = { person: SquadPerson; at: string };
export type SquadRound = { start: number; end: number; people: SquadPerson[]; earned: boolean };

export function squadRounds(counts: readonly SquadCount[]): SquadRound[] {
  const sorted = counts
    .map((c) => ({ person: c.person, t: new Date(c.at).getTime() }))
    .filter((c) => Number.isFinite(c.t))
    .sort((a, b) => a.t - b.t);
  const rounds: SquadRound[] = [];
  for (const c of sorted) {
    if (rounds.filter((r) => r.earned).length >= PASS_MAX) break;
    const cur = rounds[rounds.length - 1];
    if (cur && !cur.earned && c.t < cur.end) {
      cur.people.push(c.person);
      if (cur.people.length >= TEAMMATES_PER_PASS) cur.earned = true;
    } else {
      rounds.push({ start: c.t, end: c.t + SQUAD_DAYS * DAY_MS, people: [c.person], earned: TEAMMATES_PER_PASS <= 1 });
    }
  }
  return rounds;
}

// Months earned: one for every round that reached five in time.
export function monthsEarned(rounds: readonly SquadRound[]): number {
  return Math.min(PASS_MAX, rounds.filter((r) => r.earned).length);
}

// Where the player stands right now:
//   "open"    a round is running: who counted and when it ends
//   "missed"  the last round ran out short: how many it got
//   "idle"    nothing running (no friend yet, or the last round earned)
export type SquadStanding =
  | { kind: "idle" }
  | { kind: "open"; people: SquadPerson[]; endsAt: string }
  | { kind: "missed"; got: number };

export function squadStanding(rounds: readonly SquadRound[], now: number): SquadStanding {
  const last = rounds[rounds.length - 1];
  if (!last || last.earned) return { kind: "idle" };
  if (now < last.end) return { kind: "open", people: last.people, endsAt: new Date(last.end).toISOString() };
  return { kind: "missed", got: last.people.length };
}

// THE REMINDERS (Coach Yinka Dec 1 2026: "yes add those notifications"):
// while a round runs short of five, one push once a day or less is left,
// one more once 3 hours or less are left. Which one is due now, or none.
export const SQUAD_REMIND_DAY_HOURS = 24;
export const SQUAD_REMIND_LAST_HOURS = 3;
export function squadReminderStage(endsAt: string, now: number): "day" | "last" | null {
  const left = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(left) || left <= 0) return null;
  if (left <= SQUAD_REMIND_LAST_HOURS * 3_600_000) return "last";
  if (left <= SQUAD_REMIND_DAY_HOURS * 3_600_000) return "day";
  return null;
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

// The five places toward the NEXT month: the friends who counted in the
// round that is running, then friends who joined and have not posted, then
// the open places.
export function squadSlots(trained: readonly SquadPerson[], joined: readonly SquadPerson[]): SquadSlot[] {
  const slots: SquadSlot[] = trained.slice(0, TEAMMATES_PER_PASS).map((p) => ({ state: "trained", name: p.name }));
  for (const p of joined) {
    if (slots.length >= TEAMMATES_PER_PASS) break;
    slots.push({ state: "joined", name: p.name });
  }
  while (slots.length < TEAMMATES_PER_PASS) slots.push({ state: "open", name: null });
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
  // months earned and not started yet
  ready: number;
  // an earned month that is running: the day it runs to, as words
  runningUntil: string | null;
  // the whole days left of a running earned month (the countdown), or null
  daysLeft?: number | null;
  // the 5 days of a running round end at this instant (ISO), for the live
  // countdown; null when no round is running (Dec 1 2026)
  endsAt?: string | null;
  title: string;
  body: string;
  // the line under the places when a teammate joined and has not posted
  waiting: string | null;
  // null once every month an account can earn has been earned
  canEarnMore: boolean;
  // the button that uses an earned month: "Start my month" for a free
  // player, "Make my next month free" for a player who pays by card
  start: string;
  // one line for a player who pays: their next month is free
  note: string | null;
};

export const SQUAD_TITLE = `Get ${TEAMMATES_PER_PASS} friends in ${SQUAD_DAYS} days. Get a month of ${PRO_PRODUCT_NAME} free.`;
export const SQUAD_BODY = `A friend counts after joining with your link and posting a first timed training. Your ${SQUAD_DAYS} days start when your first friend posts.`;
// a round is running: where it stands and when it ends, in words a build
// without the live countdown still shows
export function squadOpenBody(got: number, endsWords: string): string {
  return `${got} of ${TEAMMATES_PER_PASS} so far. Your ${SQUAD_DAYS} days end ${endsWords}.`;
}
// the last round ran out short
export function squadMissedBody(got: number): string {
  return `Time ran out at ${got} of ${TEAMMATES_PER_PASS}. Your next ${SQUAD_DAYS} days start when your next friend posts a timed training.`;
}
export const SQUAD_READY_TITLE = `You earned a month of ${PRO_PRODUCT_NAME}.`;
export const SQUAD_READY_BODY = `${TEAMMATES_PER_PASS} friends trained in ${SQUAD_DAYS} days. Start it when you're ready: your weeks are built around you for ${PASS_DAYS} days. No card.`;
export const SQUAD_START = "Start my month";
export const SQUAD_SEND = "Send my link";
export const SQUAD_NOT_READY = "There is no earned month to start yet.";
export const SQUAD_ALREADY_MEMBER = `You already have ${PRO_PRODUCT_NAME}. Your earned month is kept for later.`;
export const SQUAD_FAILED = "We could not start your month. Try again in a minute.";

// A PLAYER WHO ALREADY PAYS (Coach Yinka, Nov 26 2026: "a paying member
// should get their next month free"). Before this the same card promised
// them a month of the membership they already had, and Start my month
// refused. Now three teammates who train make their NEXT MONTH FREE: the
// month's price is put on their account as a credit and their next charge
// is nothing (lib/elite/pro-server.ts creditNextMonth). Same teammates,
// same count, same six months at most.
export const SQUAD_PAID_TITLE = `Get ${TEAMMATES_PER_PASS} friends in ${SQUAD_DAYS} days. Your next month is free.`;
export const SQUAD_PAID_READY_TITLE = "You earned a free month.";
export const SQUAD_PAID_READY_BODY = `${TEAMMATES_PER_PASS} friends trained in ${SQUAD_DAYS} days. Tap below and your next month of ${PRO_PRODUCT_NAME} costs nothing.`;
export const SQUAD_PAID_START = "Make my next month free";
export const SQUAD_PAID_NOTE = `Your next month of ${PRO_PRODUCT_NAME} is free.`;
// a paid membership that is set to stop: the month waits, and starts the
// usual way once the paid one has ended
export const SQUAD_KEPT_UNTIL_END = `Your earned month is kept. Start it when your paid month of ${PRO_PRODUCT_NAME} ends.`;
// how long the "next month is free" line stays after the tap: one billing
// month, by which time the free charge has gone through
export const PAID_NOTE_DAYS = 31;

// WHAT BRINGING THREE TEAMMATES EARNS, by who the player is. One rule, so
// the card can never again promise a player something they cannot use:
//   "month"            a free player, or one on an earned month: a month of
//                      Strive Pro, started with a tap
//   "next_month_free"  pays for Strive Pro by card: their next month is free
//   "none"             already has the app with nothing to pay (lifetime
//                      access, or a membership the coaches switched on):
//                      there is nothing to give them, so nothing is promised
export type SquadPrize = "month" | "next_month_free" | "none";

export function squadPrize(i: { memberOn: boolean; earnedMonthRunning: boolean; paysByCard: boolean }): SquadPrize {
  if (!i.memberOn || i.earnedMonthRunning) return "month";
  return i.paysByCard ? "next_month_free" : "none";
}

export const SQUAD_NO_PRIZE_TITLE = "Bring your friends.";
export const SQUAD_NO_PRIZE_BODY = "Every friend who trains makes your friends board and your club stronger.";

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
  if (joined.length === 1) return `${first} joined. ${first} counts after posting a first timed training.`;
  return `${first} and ${joined.length - 1} more joined. Each friend counts after posting a first timed training.`;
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

// "Free month of Strive Pro · 12 days left", on Train and on the squad card
export function countdownLine(daysLeft: number): string {
  return `Free month of ${PRO_PRODUCT_NAME} · ${daysLeft === 1 ? "1 day" : `${daysLeft} days`} left`;
}

export function buildSquad(i: {
  // the friends who counted in the round that is running (none when no
  // round is running)
  trained: readonly SquadPerson[];
  joined: readonly SquadPerson[];
  // the running round: when it ends, as an instant and in words
  endsAt?: string | null;
  endsWords?: string | null;
  // the last round ran out short at this many friends
  missed?: number | null;
  // months earned so far (the rounds that reached five); the months held
  // when left out
  earnedMonths?: number;
  passes: readonly { started: boolean; running: boolean }[];
  runningUntil: string | null;
  daysLeft?: number | null;
  // what three teammates earn this player (squadPrize); a free player's
  // month when left out
  prize?: SquadPrize;
  // the "next month is free" line (paidNote), for a player who pays
  note?: string | null;
}): Squad {
  const prize = i.prize ?? "month";
  const earnedMonths = i.earnedMonths ?? i.passes.length;
  const open = Boolean(i.endsAt);
  const waitBody = open
    ? squadOpenBody(i.trained.length, i.endsWords ?? "soon")
    : i.missed
      ? squadMissedBody(i.missed)
      : SQUAD_BODY;
  const paying = prize === "next_month_free";
  // with nothing to give, nothing is "ready": an earned month is kept on
  // the account and the card only shows who has trained
  const ready = prize === "none" ? 0 : i.passes.filter((p) => !p.started).length;
  if (prize === "none") {
    return {
      slots: squadSlots(i.trained, i.joined),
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
  return {
    slots: squadSlots(i.trained, i.joined),
    ready,
    runningUntil: i.runningUntil,
    daysLeft: i.runningUntil ? (i.daysLeft ?? null) : null,
    endsAt: ready > 0 ? null : (i.endsAt ?? null),
    title: paying ? (ready > 0 ? SQUAD_PAID_READY_TITLE : SQUAD_PAID_TITLE) : ready > 0 ? SQUAD_READY_TITLE : SQUAD_TITLE,
    body: ready > 0 ? (paying ? SQUAD_PAID_READY_BODY : SQUAD_READY_BODY) : waitBody,
    waiting: waitingLine(i.joined),
    canEarnMore: earnedMonths < PASS_MAX,
    start: paying ? SQUAD_PAID_START : SQUAD_START,
    note: paying ? (i.note ?? null) : null,
  };
}
