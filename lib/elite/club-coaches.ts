// CLUB COACHES AND THE COACH VIEW (Coach Yinka, Dec 7 2026: "build the
// coach view"). The pure rules and every word, shared by the server, the
// website and the iPhone app (@shared/club-coaches).
//
// The pitch to a partner club: "Free app, your players race each other on
// training, your coaches see who's working, and your club earns every
// month. You send one message." This is the "your coaches see who's
// working" part: a real club's coach sees which of the club's players
// train on their own and how much.
//
// WHAT A CLUB COACH SEES, for the one club they coach and nothing else:
// every member of the club, their profile photo and short name, their
// TIMED training in the period (sessions and minutes; gym and typed time
// never count, training-clock.ts), a bar against the club's top player,
// and the last day they trained. NEVER a training photo, a post, a note,
// props, or a link to anything a coach could not already see.
//
// WHO IS A CLUB COACH: an ordinary signed-in account that Strive staff
// listed against the club (migration 102, /coach/free). Not a member of
// the club, never in its race or matchup. A club's captain can never add
// one: partner deals are made by Strive.
import { firstNameOf, lastTrainedLabel, shortName, weekOf, initialsOf, type Kind } from "./tracker";
import { countsOnBoards, type Proof } from "./training-clock";
import { fmtDuration } from "./time-trained";
import { shiftDay } from "./time";

// At most this many coaches on one club.
export const CLUB_COACHES_MAX = 5;

// ---- Who may read a club's coach view ------------------------------------

// Strive staff (role coach or admin) see every club's; anyone else only a
// club they are listed on. A member of the club, its captain included, is
// not a coach by being on the club.
export function mayReadCoachView(input: { role: string; clubId: string; coachOf: ReadonlySet<string> }): boolean {
  if (input.role !== "player") return true;
  return input.coachOf.has(input.clubId);
}

// ---- Adding a coach (staff only) -----------------------------------------

// What the staff typed: an exact email, or an exact @username.
export type CoachHandle = { kind: "email"; value: string } | { kind: "username"; value: string };
export function parseCoachHandle(raw: unknown): CoachHandle | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return { kind: "email", value: s.toLowerCase() };
  const name = s.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(name) ? { kind: "username", value: name } : null;
}

export type CoachAdd = "ok" | "not_staff" | "no_account" | "staff_account" | "already" | "full" | "ended";
export function coachAddDecision(input: {
  adderRole: string; // the one adding: must be Strive staff
  target: { role: string } | null; // the account found, or none
  already: boolean; // already a coach of this club
  count: number; // coaches the club has now
  ended: boolean; // the club ended
}): CoachAdd {
  if (input.adderRole === "player") return "not_staff";
  if (!input.target) return "no_account";
  if (input.target.role !== "player") return "staff_account";
  if (input.already) return "already";
  if (input.ended) return "ended";
  if (input.count >= CLUB_COACHES_MAX) return "full";
  return "ok";
}

export const COACH_ADD_REFUSED: Record<Exclude<CoachAdd, "ok">, string> = {
  not_staff: "Only Strive staff can add a club coach.",
  no_account: "No account has that email or @username. The coach makes a free account in the app first.",
  staff_account: "That is a Strive staff account. Strive staff already see every club.",
  already: "That account already coaches this club.",
  ended: "That club has ended.",
  full: `A club has ${CLUB_COACHES_MAX} coaches at most. Remove one first.`,
};

export const COACHES_OFF = "Club coaches are not switched on yet.";

// ---- What the players are told ----------------------------------------------

// The line on the club page for its members, when the club has coaches.
// "Coach Mike sees this club's training time."
// "Coaches Mike and Dana see this club's training time."
// "Coaches Mike, Dana and Sam see this club's training time."
export function coachesLine(fullNames: readonly string[]): string | null {
  const names = fullNames.map((n) => firstNameOf(n) || "your coach").filter(Boolean);
  if (names.length === 0) return null;
  if (names.length === 1) return `Coach ${names[0]} sees this club's training time.`;
  const list = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Coaches ${list} see this club's training time.`;
}

// ---- The coach view ---------------------------------------------------------

export const COACH_VIEW_LINE = "Training on their own, timed in the app. Practice is not counted.";
export const COACH_VIEW_CARD = (club: string) => `You coach ${club}`;
export const COACH_VIEW_BUTTON = "Coach view";
export const COACH_VIEW_EMPTY = "No players in this club yet.";
export const NO_TIMED_TRAINING = "No timed training yet";

export type CoachPeriod = "week" | "four";
export const COACH_PERIODS: { id: CoachPeriod; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "four", label: "Last 4 weeks" },
];

export function cleanPeriod(raw: unknown): CoachPeriod {
  return raw === "four" ? "four" : "week";
}

// The days a period covers, New York weeks, Monday to Sunday, the same
// week the friends board uses: this week; or this week and the 3 before.
export function periodRange(period: CoachPeriod, today: string): { since: string; until: string } {
  const { monday, sunday } = weekOf(today);
  return { since: period === "four" ? shiftDay(monday, -21) : monday, until: sunday };
}

// "Last trained Tuesday", "Trained today", "Last trained yesterday".
export function coachLastLine(day: string | null | undefined, today: string): string {
  if (!day) return NO_TIMED_TRAINING;
  const label = lastTrainedLabel(day, today);
  if (label === "Trained today") return label;
  return `Last trained ${label === "Yesterday" ? "yesterday" : label}`;
}

export type CoachLog = { profile_id: string; trained_on: string; minutes: number; kind: Kind; proof?: Proof | null };
export type CoachMember = { id: string; fullName: string; photo: string | null };

export type CoachRow = {
  id: string;
  name: string; // first name and last initial
  initials: string;
  photo: string | null; // the profile photo, never a training photo
  sessions: number;
  minutes: number;
  time: string; // "4h 20m", or NO_TIMED_TRAINING
  share: number; // 0 to 1, against the club's top player in the period
  last: string; // "Last trained Tuesday"
};

export type CoachTotals = { players: number; trained: number; minutes: number; total: string; perPlayer: string };

// Only timed training counts: never gym, never a typed length.
export function countsForCoach(l: { kind: Kind; proof?: Proof | null }): boolean {
  return l.kind === "training" && countsOnBoards(l.proof);
}

// Every member as a row, the most timed minutes first. `logs` may hold any
// days and any kinds: only the period's timed training is summed. `lastDay`
// is the last day each member timed training, from wherever the server
// read it.
export function coachRows(input: {
  members: readonly CoachMember[];
  logs: readonly CoachLog[];
  lastDay: ReadonlyMap<string, string>;
  period: CoachPeriod;
  today: string;
}): { rows: CoachRow[]; totals: CoachTotals } {
  const { since, until } = periodRange(input.period, input.today);
  const ids = new Set(input.members.map((m) => m.id));
  const minutes = new Map<string, number>();
  const sessions = new Map<string, number>();
  for (const l of input.logs) {
    if (!ids.has(l.profile_id) || !countsForCoach(l) || l.trained_on < since || l.trained_on > until) continue;
    minutes.set(l.profile_id, (minutes.get(l.profile_id) ?? 0) + l.minutes);
    sessions.set(l.profile_id, (sessions.get(l.profile_id) ?? 0) + 1);
  }
  const top = Math.max(0, ...minutes.values());
  const rows = input.members
    .map((m): CoachRow => {
      const name = shortName(m.fullName);
      const mins = minutes.get(m.id) ?? 0;
      return {
        id: m.id,
        name,
        initials: initialsOf(name),
        photo: m.photo,
        sessions: sessions.get(m.id) ?? 0,
        minutes: mins,
        time: mins > 0 ? fmtDuration(mins) : NO_TIMED_TRAINING,
        share: top > 0 ? mins / top : 0,
        last: coachLastLine(input.lastDay.get(m.id) ?? null, input.today),
      };
    })
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  return {
    rows,
    totals: {
      players: rows.length,
      trained: rows.filter((r) => r.minutes > 0).length,
      minutes: total,
      total: fmtDuration(total),
      perPlayer: fmtDuration(rows.length ? Math.round(total / rows.length) : 0),
    },
  };
}

// "3 sessions" / "1 session"
export function sessionsWord(n: number): string {
  return `${n} ${n === 1 ? "session" : "sessions"}`;
}
