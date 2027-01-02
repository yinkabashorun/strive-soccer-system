// The free app: the pure rules (Nov 18 2026, migration 069).
//
// Coach Yinka's words for it: "a BeReal app for soccer players to share
// training to friends they have added on the app, then also the
// accountability piece". A player posts a photo of today's training with
// how long it was, sees the friends they added do the same, and keeps a
// week against a target on the days they planned. No drills, no courses,
// no plan from us. His rule for it: "super simplified, even if we have to
// remove ideas".
//
// What this file will never grow: a streak, a count of days missed, a
// score, or a board of all players. The one number is time trained, and
// the only people a player is ever shown next to are their own friends.
import { cleanQuoteLook, type QuoteStyle } from "./card-look";
import { cleanCorner, cleanLead, type Corner, type Lead } from "./photo-corner";
import { isOffensive } from "./text-filter";
import { fmtDuration } from "./time-trained";
import { shiftDay } from "./time";
import { countsOnBoards, type Proof } from "./training-clock";
import type { Role } from "./types";

// ---- The four quiz answers --------------------------------------------

// Asked first. It is the player's age band, and the one thing that
// decides whether they log gym work (tracksGym). Level is about the team
// and never about age: an ECNL player in high school picks "High school"
// here and "ECNL, MLS NEXT or similar" there.
export const GRADES = [
  { id: "middle_or_younger", label: "Middle school or younger" },
  { id: "high_school", label: "High school" },
  { id: "college_or_older", label: "College or older" },
] as const;

export const LEVELS = [
  { id: "rec", label: "Rec or town team" },
  { id: "travel", label: "Travel or club team" },
  { id: "elite", label: "ECNL, MLS NEXT or similar" },
  { id: "high_school", label: "High school team only" },
  { id: "college", label: "College team" },
] as const;

export const SEASONS = [
  { id: "in_season", label: "In season", detail: "Team training and games most weeks" },
  { id: "off_season", label: "Off season", detail: "Little or no team training right now" },
] as const;

export const GOALS = [
  { id: "start", label: "Start for my team" },
  { id: "higher_team", label: "Make a higher team" },
  { id: "college", label: "Play in college" },
  { id: "pro", label: "Go pro" },
] as const;

export type Grade = (typeof GRADES)[number]["id"];
export type Level = (typeof LEVELS)[number]["id"];
export type Season = (typeof SEASONS)[number]["id"];
export type Goal = (typeof GOALS)[number]["id"];

// The season in a sentence ("4h, in season" on Settings); null before the
// quiz is answered.
export function seasonWord(season: string | null | undefined): string | null {
  const s = SEASONS.find((x) => x.id === season);
  return s ? s.label.toLowerCase() : null;
}

export type QuizAnswers = { grade: Grade; level: Level; season: Season; goal: Goal };

// The questions, in the order they are asked.
export const QUIZ_QUESTIONS = ["grade", "level", "season", "goal"] as const;

const idIn = <T extends { id: string }>(list: readonly T[], v: unknown): v is T["id"] =>
  typeof v === "string" && list.some((x) => x.id === v);

// The quiz is four taps. Anything else is refused.
export function validateQuiz(input: {
  grade?: unknown;
  level?: unknown;
  season?: unknown;
  goal?: unknown;
}): QuizAnswers | null {
  if (
    !idIn(GRADES, input.grade) ||
    !idIn(LEVELS, input.level) ||
    !idIn(SEASONS, input.season) ||
    !idIn(GOALS, input.goal)
  ) {
    return null;
  }
  return { grade: input.grade, level: input.level, season: input.season, goal: input.goal };
}

export const labelOf = <T extends { id: string; label: string }>(
  list: readonly T[],
  id: string | null | undefined
): string => list.find((x) => x.id === id)?.label ?? "";

// ---- The weekly target ------------------------------------------------

// The recommended target, by season (elite_target_table). `max` is set
// when the recommendation is a range.
export type TargetRow = { season: Season; minutes: number; minutes_max: number | null };

// Coach Yinka's numbers (Nov 18 2026), also the seed of migration 069:
// in season 4 extra hours a week; off season 6 to 12 hours a week. Used
// only when the table cannot be read.
export const DEFAULT_TARGETS: TargetRow[] = [
  { season: "in_season", minutes: 240, minutes_max: null },
  { season: "off_season", minutes: 360, minutes_max: 720 },
];

export function recommendation(table: TargetRow[], season: Season): TargetRow {
  return (
    table.find((r) => r.season === season) ??
    DEFAULT_TARGETS.find((r) => r.season === season)!
  );
}

// A target is set in half-hour steps.
export const TARGET_STEP = 30;
export const TARGET_MIN = 30;
export const TARGET_MAX = 2400;

export function cleanTarget(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  const stepped = Math.round(n / TARGET_STEP) * TARGET_STEP;
  if (stepped < TARGET_MIN || stepped > TARGET_MAX) return null;
  return stepped;
}

export function stepTarget(current: number, direction: 1 | -1): number {
  const next = current + direction * TARGET_STEP;
  return Math.min(TARGET_MAX, Math.max(TARGET_MIN, next));
}

// "4 hours" when it is whole hours, otherwise "4h 30m".
function hoursWords(minutes: number): string {
  if (minutes % 60 === 0) {
    const h = minutes / 60;
    return h === 1 ? "1 hour" : `${h} hours`;
  }
  return fmtDuration(minutes);
}

function rangeWords(row: TargetRow): string {
  if (!row.minutes_max) return hoursWords(row.minutes);
  if (row.minutes % 60 === 0 && row.minutes_max % 60 === 0) {
    return `${row.minutes / 60} to ${row.minutes_max / 60} hours`;
  }
  return `${fmtDuration(row.minutes)} to ${fmtDuration(row.minutes_max)}`;
}

// What the player reads after the quiz. In season it is on top of team
// training, so it says so.
export function recommendLine(row: TargetRow): string {
  const tail = row.season === "in_season" ? ", outside team training" : "";
  return `We recommend ${rangeWords(row)} a week on your own${tail}.`;
}

// ---- Logging ----------------------------------------------------------

// One tap logs one of these.
export const LOG_CHIPS = [15, 30, 45, 60, 90] as const;

// The label on a length button: "45m", "1h", "1h 30". Short enough that
// five fit across a phone.
export function chipLabel(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${h}h ${rest}` : `${h}h`;
}
export const LOG_MAX_MINUTES = 300;

// A day holds this much at most, training and gym together (071 holds it
// in the database too), so nobody can fill a week or a club's ranking
// with hours that were never trained.
export const DAY_MAX_MINUTES = 480;
export const DAY_CAP_MESSAGE = "That is more than 8 hours today. Log what you trained, a day holds 8 hours.";

// Did the database refuse a write for one of the free app's limits (071)?
export type LimitHit = "day_cap" | "club_removed" | "club_too_many" | "team_too_many" | "club_full";
export function limitHit(error: { message?: string } | null | undefined): LimitHit | null {
  const m = error?.message ?? "";
  for (const k of ["day_cap", "club_removed", "club_too_many", "team_too_many", "club_full"] as const) if (m.includes(k)) return k;
  return null;
}

// Gym work is tracked apart from training (Coach Yinka, Nov 18 2026). The
// weekly target and the ring are training only; gym has no target.
export const KINDS = [
  { id: "training", label: "Training" },
  { id: "gym", label: "Gym" },
] as const;
export type Kind = (typeof KINDS)[number]["id"];

export function cleanKind(raw: unknown): Kind | null {
  return raw === "training" || raw === "gym" ? raw : null;
}

// Gym is for older players only: in high school, or in college or older.
// It is read from the GRADE the player gave, never from the team they
// play for (a high school player on an ECNL team tracks gym).
export function tracksGym(grade: string | null | undefined): boolean {
  return grade === "high_school" || grade === "college_or_older";
}

// May this player log this kind? Training, always. Gym, only an older
// player. The server action asks this before anything is written.
export function mayLog(kind: Kind, grade: string | null | undefined): boolean {
  return kind === "training" || tracksGym(grade);
}

export const GYM_REFUSED_MESSAGE = "Gym work is logged by players in high school or older.";

export type TrainingLog = {
  id: string;
  trained_on: string;
  minutes: number;
  kind: Kind;
  created_at?: string;
  photo?: boolean; // this entry is a post: it carries a photo friends can see
  timed?: boolean; // false: the player typed how long (training-clock.ts), so it counts on their own week only
};

export function validateMinutes(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > LOG_MAX_MINUTES) return null;
  return n;
}

// ---- The week (Monday to Sunday, New York) -----------------------------

function mondayIndex(day: string): number {
  const js = new Date(day + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return (js + 6) % 7;
}

export function weekOf(today: string): { monday: string; sunday: string } {
  const monday = shiftDay(today, -mondayIndex(today));
  return { monday, sunday: shiftDay(monday, 6) };
}

export function logsThisWeek(logs: TrainingLog[], today: string): TrainingLog[] {
  const { monday, sunday } = weekOf(today);
  return logs.filter((l) => l.trained_on >= monday && l.trained_on <= sunday);
}

// A player's own row on a board: their training this week that counts
// beyond their own week (training-clock.ts). Their ring counts all of it.
export function boardMinutes(logs: TrainingLog[]): number {
  return logs.reduce((s, l) => (l.kind === "training" && l.timed !== false ? s + l.minutes : s), 0);
}

const sumOf = (logs: { minutes: number; kind: Kind }[], kind: Kind) =>
  logs.reduce((s, l) => (l.kind === kind ? s + l.minutes : s), 0);

export type WeekProgress = {
  minutes: number; // training this week, never capped
  gymMinutes: number; // gym this week, apart
  target: number;
  percent: number; // 0 to 100, for the ring only: training against the target
};

// Gym never fills the ring: the percent is training alone.
export function weekProgress(logs: TrainingLog[], target: number, today: string): WeekProgress {
  const week = logsThisWeek(logs, today);
  const minutes = sumOf(week, "training");
  const percent = target > 0 ? Math.min(100, Math.round((minutes / target) * 100)) : 0;
  return { minutes, gymMinutes: sumOf(week, "gym"), target, percent };
}

// All time is training hours. Gym is counted on its own.
export function allTimeMinutes(logs: { minutes: number; kind: Kind }[]): number {
  return sumOf(logs, "training");
}

export function gymThisWeekLine(gymMinutes: number): string | null {
  return gymMinutes > 0 ? `Gym this week: ${fmtDuration(gymMinutes)}` : null;
}

const SHORT_MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SHORT_DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "Nov 16" for a YYYY-MM-DD day.
export function shortDate(day: string): string {
  const d = new Date(day + "T00:00:00Z");
  return `${SHORT_MONTH[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

// "Mon, Nov 16"
export function dayLabel(day: string): string {
  const d = new Date(day + "T00:00:00Z");
  return `${SHORT_DAY[d.getUTCDay()]}, ${shortDate(day)}`;
}

// "Nov 16 to Nov 22"
export function weekLabel(today: string): string {
  const { monday, sunday } = weekOf(today);
  return `${shortDate(monday)} to ${shortDate(sunday)}`;
}

export function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

// ---- Planning the week ------------------------------------------------

// Days are numbered Monday 0 to Sunday 6, the same as the training week.
export const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export function dayIndexOf(day: string): number {
  return mondayIndex(day);
}

// The days a player picked: whole numbers 0 to 6, each once, in order. At
// least one day, or it is not a plan.
export function cleanPlanDays(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const days = new Set<number>();
  for (const v of raw) {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 6) return null;
    days.add(n);
  }
  if (days.size === 0) return null;
  return [...days].sort((x, y) => x - y);
}

// The weekly target spread over the planned days, to the nearest five
// minutes. A guide for the day, never a mark to be judged against.
export function perDayMinutes(target: number, dayCount: number): number {
  if (dayCount <= 0 || target <= 0) return 0;
  return Math.max(5, Math.round(target / dayCount / 5) * 5);
}

// NOTHING IS SHOWN AS OWED (Coach Yinka, Nov 29 2026: "just show how many
// hours they've trained and let them compete but you don't have to show
// how many they need to train. No need to demotivate"). The target stays
// behind the scenes (it sizes one session for "1 session away from beating
// Nico"); no line or ring tells a player how much is left.

// "4 days a week." The days a player picked, never an amount per day.
export function splitLine(dayCount: number): string | null {
  if (dayCount <= 0) return null;
  return dayCount === 1 ? "1 day a week." : `${dayCount} days a week.`;
}

// How much of a ring is gold in the free app: your training this week
// against the most anyone on your friends board trained. On top of the
// board (or alone on it) with any training, the ring is full. Nothing
// trained, nothing gold. The target never fills a ring.
export function raceShare(mine: number, board: readonly { minutes: number }[] | null | undefined): number {
  const me = Math.max(0, Number(mine) || 0);
  if (me <= 0) return 0;
  const top = Math.max(me, ...(board ?? []).map((r) => Math.max(0, Number(r.minutes) || 0)));
  return Math.min(1, me / top);
}

// "Mon, Wed, Fri"
export function planDaysLabel(days: number[]): string {
  return days.map((d) => DAY_SHORT[d]).join(", ");
}

// One mark of the seven-day strip under the ring. A planned day is
// outlined, a day with training logged is filled, today is marked. A
// planned day with nothing logged is only an outline: the strip never
// says a day was missed.
export type StripDay = {
  day: string; // YYYY-MM-DD
  index: number; // 0 = Monday
  letter: string;
  planned: boolean;
  trained: boolean;
  today: boolean;
  minutes: number; // training that day
};

export function weekStrip(logs: TrainingLog[], planDays: number[], today: string): StripDay[] {
  const { monday } = weekOf(today);
  return DAY_LETTERS.map((letter, index) => {
    const day = shiftDay(monday, index);
    const minutes = logs.reduce(
      (s, l) => (l.trained_on === day && l.kind === "training" ? s + l.minutes : s),
      0
    );
    return {
      day,
      index,
      letter,
      planned: planDays.includes(index),
      trained: minutes > 0,
      today: day === today,
      minutes,
    };
  });
}

// What a screen reader says for one mark of the strip.
export function stripDayLabel(d: StripDay): string {
  const what = d.trained
    ? `${fmtDuration(d.minutes)} trained`
    : d.planned
      ? "a training day"
      : "nothing planned";
  return `${DAY_NAMES[d.index]}, ${shortDate(d.day)}${d.today ? ", today" : ""}: ${what}`;
}

// The one line under the strip, in two parts so the first can be set
// heavier: "Trained today." then "Next up: Friday." It only
// ever looks at today and forward: what was done today, or the next day
// that is planned this week. With neither to say, there is no line.
export type TodayLine = { strong: string; rest: string };

export function todayLine(logs: TrainingLog[], planDays: number[], today: string): TodayLine | null {
  const at = dayIndexOf(today);
  const trained = logs.some((l) => l.trained_on === today && l.kind === "training");
  const next = planDays.find((d) => d > at);
  const nextUp = next === undefined ? "" : `Next up: ${DAY_NAMES[next]}.`;
  if (trained) return { strong: "Trained today.", rest: nextUp };
  if (planDays.includes(at)) return { strong: "Today is a training day.", rest: "" };
  return nextUp ? { strong: "", rest: nextUp } : null;
}

// "Thursday, Nov 19"
export function longDayLabel(day: string): string {
  return `${DAY_NAMES[dayIndexOf(day)]}, ${shortDate(day)}`;
}

// ---- Friends ----------------------------------------------------------

// Two accounts are friends as one stored pair, the smaller id first, so
// the same two people can never be stored twice. Nobody is their own
// friend.
export function friendPair(x: string, y: string): { a: string; b: string } | null {
  if (!x || !y || x === y) return null;
  return x < y ? { a: x, b: y } : { a: y, b: x };
}

// What a friend sees of a name: the first name and the last initial.
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A teammate";
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1].replace(/\.$/, "");
  return `${parts[0]} ${last[0].toUpperCase()}.`;
}

// The week with your friends: you and the friends you connected with by
// link, ordered by TRAINING time this week (gym never counts). It starts
// again every Monday with the week. People on the same time share a
// place. Only the top ten are listed, and you are always on it.
export type BoardEntry = { id: string; name: string; minutes: number; starred?: boolean; photo?: string | null };
export type BoardRow = BoardEntry & { place: number; time: string; me: boolean };
// TOP 5 (Coach Yinka, Dec 26 2026: "keep leaderboards as top 5 for now for
// friends and everyone"). Below 5th, the player's own row comes after, with
// the one player right above them, so "1 session away from beating Nico"
// always names the next player up.
export const BOARD_CAP = 5;
export const BOARD_TITLE = "This week with your friends";
// Friends with no friends yet (the voice guide, moment 7): the website's
// feed and the app's Friends tab say the same two lines.
// A player with no friends yet sees ONE card (Coach Yinka, Nov 30 2026, on
// four boxes stacked on a new player's Friends tab): bring your teammates in.
export const FRIENDS_EMPTY_TITLE = "Bring your squad in";
export const FRIENDS_EMPTY_LINE = "Your feed fills up when your teammates join.";
export const BOARD_EMPTY_LINE = "Send your link to a teammate and see who trains more this week.";

export function friendsBoard(entries: BoardEntry[], meId: string, cap: number = BOARD_CAP): BoardRow[] {
  const sorted = [...entries].sort(
    (x, y) => y.minutes - x.minutes || x.name.localeCompare(y.name) || x.id.localeCompare(y.id)
  );
  // One place each: a tie is broken by name, so two players never show
  // the same number (Coach Yinka saw two 5s on the same board).
  const rows = sorted.map((e, i) => ({ ...e, place: i + 1, time: fmtDuration(e.minutes), me: e.id === meId }));
  const top = rows.slice(0, cap);
  const at = rows.findIndex((r) => r.me);
  if (at < 0 || at < cap) return top;
  // the player to pass next, then you
  return at - 1 >= cap ? [...top, rows[at - 1], rows[at]] : [...top, rows[at]];
}

export function addFriendQuestion(name: string): string {
  return `Send ${name} a friend request?`;
}

// Since 072 a link sends a request; the owner accepts it.
export function friendRequestLine(name: string): string {
  return `When ${name} accepts, you see each other's training and the photos you post.`;
}
export function requestSentLine(name: string): string {
  return `Request sent. You and ${name} are friends once ${name} accepts.`;
}
export const FRIEND_REQUESTS_FULL_MESSAGE = "You have 200 friend requests waiting. Once some get accepted, you can send more.";

// "GG" for "Gary G.", "M" for "Marcus". The only picture of a person in
// the free app: there are no profile photos.
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

// ---- Clubs ------------------------------------------------------------

// A club is a roster with its own link. Any free player can start one
// (their club teammates, a new tournament team) and is its captain; a
// coach makes the Dec 19 5v5 ones. A player's clubs show on their
// profile. JOINING A CLUB DOES NOT MAKE FRIENDS (Coach Yinka, Nov 30
// 2026): clubmates see each other on the club page and in the Clubs feed,
// and can still send each other a friend request. Clubs are found by link
// only: there is no list of clubs and no search.
export const CLUB_CAP = 30; // members a club (20 until Dec 1 2026, Coach Yinka: "let a club have 30"; 098 holds it)
export const CLUBS_PER_PLAYER = 3; // clubs a player can be on
export const CLUB_NAME_MAX = 40;

export type ClubKind = "player" | "coach";

// A club name: plain text, one line, 40 characters, and never something
// that reads as a link or a handle.
export function cleanClubName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!name || name.length > CLUB_NAME_MAX) return null;
  if (/https?:|www\.|:\/\/|@\w|\.(com|net|org|io|co|gg|me|ly|app|link|tv)\b/i.test(name)) return null;
  if (isOffensive(name)) return null;
  return name;
}

export const CLUB_NAME_MESSAGE = "Give the crew a name of up to 40 letters, with no links and nothing offensive.";

// A club's code has the same shape as a player's link code.
export const cleanClubCode = (raw: unknown): string | null => cleanReferralCode(raw);

export function clubLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/+$/, "")}/join?club=${code}`;
}

// A signed-in free account that opens a club's link: its Friends tab with
// the code along, where one sheet asks "Join <club>?".
export function clubAskPath(code: string): string {
  return `/log?club=${code}`;
}

export function clubAskQuestion(name: string): string {
  return `Ask to join ${name}?`;
}

// Since 073 a club's link sends a request; the captain (or the coaches, for
// a club a coach made) lets the player in.
export function clubAskLine(byCoach: boolean): string {
  return `${byCoach ? "The coaches let you in" : "The crew's captain lets you in"}. Then you see the crew's training in your Crews feed, and the crew shows on your profile.`;
}
export function clubRequestSentLine(name: string, byCoach: boolean): string {
  return `Request sent. You're in ${name} once ${byCoach ? "the coaches let" : "the captain lets"} you in.`;
}

export const CLUB_REQUESTS_PENDING_MAX = 10;
export const CLUB_REQUESTS_FULL_MESSAGE = "You have a lot of crew requests waiting already. Give the captains a little time.";

// May this player join this club? Never past either cap, never an ended
// club, never twice.
// "on_a_team": joining a team (103) while already on one (a player is on
// one team and up to 3 crews).
export type ClubJoin = "ok" | "already" | "too_many" | "full" | "archived" | "removed" | "on_a_team";

export function clubJoinDecision(input: {
  clubId: string;
  archived: boolean;
  memberCount: number;
  myClubIds: string[]; // the clubs this player is on now
}): ClubJoin {
  if (input.myClubIds.includes(input.clubId)) return "already";
  if (input.archived) return "archived";
  if (input.myClubIds.length >= CLUBS_PER_PLAYER) return "too_many";
  if (input.memberCount >= CLUB_CAP) return "full";
  return "ok";
}

// May this player start a club? Starting one puts them on it.
export function mayStartClub(myClubCount: number): boolean {
  return myClubCount < CLUBS_PER_PLAYER;
}

// What a player at the cap is told, on Start a club and on a join link.
export const CLUB_CAP_MESSAGE = `You're in ${CLUBS_PER_PLAYER} crews. Leave one to join another.`;

export const CLUB_REFUSED: Record<Exclude<ClubJoin, "ok" | "already">, string> = {
  too_many: CLUB_CAP_MESSAGE,
  full: `That crew is full. A crew holds ${CLUB_CAP} players.`,
  archived: "That crew has ended.",
  removed: "The captain took you off this crew, so its link no longer works for you.",
  on_a_team: "You're on a team already. Leave it to join another.",
};


// What the captain may do: rename, remove a member, end the club. Only on
// a club that has not ended, and only the captain (a coach's club has
// none; coaches act from /coach/free).
export function isCaptain(club: { captain_id: string | null; archived_at: string | null }, viewerId: string): boolean {
  return club.captain_id !== null && club.captain_id === viewerId && !club.archived_at;
}

// A captain removes anyone but themselves; a captain leaves by ending the
// club or by leaving, which hands the club to the member who joined
// first after them.
export function mayRemoveMember(
  club: { captain_id: string | null; archived_at: string | null },
  viewerId: string,
  memberId: string
): boolean {
  return isCaptain(club, viewerId) && memberId !== viewerId;
}

// Who captains the club when its captain leaves: the member who has been on
// it longest. Nobody left: no captain (the club ends).
export function nextCaptain(members: { profile_id: string; joined_at: string }[], leavingId: string): string | null {
  const rest = members
    .filter((m) => m.profile_id !== leavingId)
    .sort((x, y) => x.joined_at.localeCompare(y.joined_at) || x.profile_id.localeCompare(y.profile_id));
  return rest[0]?.profile_id ?? null;
}

// HANDING A CLUB OVER (Coach Yinka, Nov 26 2026: "for 3 build c"). A
// captain can make another member the captain, and a coach can give any
// club a captain (a club the coaches made has none until then, so every
// request to join waits on a coach). The new captain must be a member of
// that club right now; a club that has ended is handed to nobody.
export function mayBeCaptain(
  club: { archived_at: string | null },
  memberIds: readonly string[],
  toId: unknown
): toId is string {
  return typeof toId === "string" && toId.length > 0 && !club.archived_at && memberIds.includes(toId);
}

export const CAPTAIN_ONLY_MEMBER = "Pick a player who is in the crew.";
export const CAPTAIN_SAME = "That player is already the captain.";
export const HAND_OVER_ROW = "Make someone else captain";
export const HAND_OVER_DETAIL = "The new captain lets players in and runs the crew. You stay in it.";
export const HAND_OVER_SHEET_TITLE = "Make someone else captain";
export const HAND_OVER_SHEET_BODY = "The new captain lets players in, plans sessions and can take players off. You stay in the crew as a player.";
export function handOverAsk(name: string, club: string): string {
  return `Make ${name} the captain of ${club}?`;
}
export const HAND_OVER_ASK_BODY = "You stop being the captain. Only the new captain can hand the crew back.";
export const HAND_OVER_CONFIRM = "Make captain";

// The one text the coaches get for a reported club name.
export function clubReportText(club: string, url: string): string {
  return `A crew name in the free app was reported: "${club}". Look at it here: ${url}`;
}

// A player's profile, as their friends and coaches see it: their photo
// (or initials), first name and last initial, their clubs, their training
// this week and all time, and the posts the viewer may see. No bio, no
// follower count, no age or grade.
export type Profile = {
  id: string;
  name: string; // "Gary G."
  initials: string;
  photo: string | null; // a signed address, only for those who may see it
  clubs: { id: string; name: string }[]; // up to CLUBS_PER_PLAYER
  weekMinutes: number; // training this week
  allMinutes: number; // training, all time
  you: boolean;
  friend: boolean; // the viewer and this player are friends
  posts: GridPostView[]; // newest first, only the ones the viewer may see
  week: { day: string; minutes: number; kind: Kind }[]; // this week's entries
  propsPost: { id: string; propped: boolean } | null; // their latest post the viewer may give props on
  aura: AuraLevel;
  levelName: string | null; // the level they play at, from the quiz, in its own words
  playingFor: string | null; // the player's own line
  starred: boolean; // a coach gave them the star
  // how much of the profile the viewer was given (profileView): "public"
  // carries no posts, no week entries and no props
  view?: ProfileView;
  // their @username (081), shown under the name on the profile. The name
  // ("Gary G.") stays the name everywhere else: the feed, the boards and
  // the clubs read as the people you know; the username is how you tell
  // who someone is on their own profile.
  username?: string | null;
};

// Who may open a profile, and how much of it (Coach Yinka, Dec 7 2026: "you
// can see anybody on the app and see how much they train and be able to add
// them off of their profile"; lib/elite/discovery.ts):
//   "full"    the player, their friends, their clubmates (who already see
//             each other on the club page and in the Clubs feed), and
//             coaches: the whole profile, with the training photos the
//             viewer may see (the feed's rules)
//   "public"  any other player, while the profile's owner is findable (101
//             discoverable): the card (photo, short name, @username, the
//             star, level, Playing for, this week and all time) and their
//             clubs, NEVER a training photo or a post
//   "open"    the public card, plus their posts for Everyone on the grid,
//             while the owner's posts are open (Dec 10 2026: findable and
//             not private, 104). Builds before 28 read it as the whole
//             profile and draw the grid, which holds only those posts.
//   null      nothing at all
// A block either way closes it, whatever else is true. A player who switched
// discovery off (or before 101 is applied, when nobody reads as findable)
// opens only for the "full" group, the rule before Dec 7.
export type ProfileView = "full" | "open" | "public";
export function profileView(input: {
  viewerId: string;
  staff: boolean;
  targetId: string;
  friendIds: ReadonlySet<string>;
  clubmateIds?: ReadonlySet<string>;
  blocks: Block[];
  // the owner is findable; absent reads as not (fail closed)
  discoverable?: boolean;
  // the owner's account is not private (104); absent reads as private
  openPosts?: boolean;
}): ProfileView | null {
  if (input.staff) return "full";
  if (input.viewerId === input.targetId) return "full";
  if (blockedEitherWay(input.blocks, input.viewerId, input.targetId)) return null;
  if (input.friendIds.has(input.targetId) || Boolean(input.clubmateIds?.has(input.targetId))) return "full";
  if (input.discoverable !== true) return null;
  return input.openPosts === true ? "open" : "public";
}

export function mayViewProfile(input: Parameters<typeof profileView>[0]): boolean {
  return profileView(input) !== null;
}

// One reported club, waiting for a coach.
export type ReportedClub = {
  club_id: string;
  name: string;
  kind: ClubKind;
  captain: string | null;
  members: number;
  reports: { reporter: string; at: string }[];
};

// Every club, for the Clubs card: its link, who joined, who captains it.
export type CoachClub = {
  id: string;
  name: string;
  kind: ClubKind;
  code: string;
  captain: string | null;
  members: string[];
  // the same members with their ids, and the captain's id, so a coach can
  // make one of them the captain
  roster?: { id: string; name: string }[];
  captainId?: string | null;
  ended: boolean;
  // players asking to join (073): the coaches let them in here
  waiting?: { id: string; name: string }[];
};

// A club as its members see it (Your clubs on My week).
export type MyClub = {
  id: string;
  name: string;
  code: string;
  kind: ClubKind;
  captain: boolean; // the viewer is its captain
  ended: boolean;
  // a team of a club organization (103); it shows under Official, never
  // under Crews, and never counts toward the 3 crews
  isTeam?: boolean;
  members: {
    id: string;
    name: string;
    captain: boolean;
    you: boolean;
    starred?: boolean;
    photo?: string | null;
    minutes?: number; // training this week
    lastDay?: string | null; // the last day they logged anything
  }[];
};

// ---- Aura ---------------------------------------------------------------

// Aura is earned by training and only by training, and it only goes up:
// a break never takes any away. A player sees it as a level, never as a
// number. The weights and the level table are a default, one place each.
//   1 a minute of training logged (gym does not count)
//   15 for a day with a photo posted (one a day, New York days)
//   60 for a week (Monday to Sunday) that reached the target
// The target a week is judged against is the one stored on that week's
// latest entry (each entry keeps the player's target at the moment it was
// logged), so changing the target later never re-judges a past week.
export const AURA_PER_MINUTE = 1;
export const AURA_PHOTO_DAY = 15;
export const AURA_WEEK_HIT = 60;
// Level 1 starts at 0; Level 11 at 7,500.
export const AURA_LEVELS = [0, 100, 300, 600, 1000, 1500, 2200, 3000, 4000, 5500, 7500] as const;

export type AuraLog = {
  trained_on: string;
  minutes: number;
  kind: Kind;
  photo: boolean;
  week_target?: number | null; // the player's target when this entry was logged
  at?: string; // when it was logged (ISO), to find a week's latest entry
};

// The target a week is judged against: the one on its latest entry that
// carries one, else the fallback (entries from before targets were kept,
// and the example account).
export function weekTargetOf(entries: AuraLog[], fallback: number): number {
  let latest: AuraLog | null = null;
  for (const l of entries) {
    if (l.week_target == null) continue;
    if (!latest || (l.at ?? "") >= (latest.at ?? "")) latest = l;
  }
  return latest?.week_target ?? fallback;
}

// The points behind a level. Internal: never shown to a player.
export function auraPoints(logs: AuraLog[], fallbackTarget: number): number {
  let total = 0;
  const photoDays = new Set<string>();
  const weeks = new Map<string, AuraLog[]>();
  for (const l of logs) {
    if (l.kind === "training") total += l.minutes * AURA_PER_MINUTE;
    if (l.photo) photoDays.add(l.trained_on);
    const { monday } = weekOf(l.trained_on);
    weeks.set(monday, [...(weeks.get(monday) ?? []), l]);
  }
  total += photoDays.size * AURA_PHOTO_DAY;
  for (const entries of weeks.values()) {
    const target = weekTargetOf(entries, fallbackTarget);
    const trained = entries.reduce((s, l) => (l.kind === "training" ? s + l.minutes : s), 0);
    if (target > 0 && trained >= target) total += AURA_WEEK_HIT;
  }
  return total;
}

export type AuraLevel = {
  level: number; // 1 to 11
  progress: number; // 0 to 1, toward the next level (1 at the top)
  toNext: number | null; // what is left to the next level; null at the top
};

export function auraLevel(points: number): AuraLevel {
  let i = 0;
  while (i + 1 < AURA_LEVELS.length && points >= AURA_LEVELS[i + 1]) i++;
  const floor = AURA_LEVELS[i];
  const next = AURA_LEVELS[i + 1];
  if (next === undefined) return { level: i + 1, progress: 1, toNext: null };
  return { level: i + 1, progress: (points - floor) / (next - floor), toNext: next - points };
}

// "Aura Level 4"
export function auraLabel(level: number): string {
  return `Aura Level ${level}`;
}

// The line on your own profile. Training is the only way up, so the line
// says how much: one minute of training is one toward the next level.
export function auraNextLine(a: AuraLevel): string | null {
  return a.toNext === null ? null : `${fmtDuration(a.toNext)} of training to Level ${a.level + 1}`;
}

// ---- The line on a profile ----------------------------------------------

// "Playing for": one plain line a player writes about who they play for, 40
// characters, no links. Friends and coaches see it on the profile; a
// friend can report it and a coach can clear it.
export const PLAYING_FOR_MAX = 40;
export const cleanPlayingFor = (raw: unknown): string | null => cleanClubName(raw);
export const PLAYING_FOR_MESSAGE = "Up to 40 letters, with no links and nothing offensive.";

// One reported line, waiting for a coach.
// A reported profile: its Playing for line, or its photo (069 section 11).
export type ReportedLine = {
  profile_id: string;
  player: string;
  what: "line" | "photo";
  line: string; // the Playing for line ("" for a photo report)
  photoUrl: string | null; // a short-lived signed address, photo reports only
  reports: { reporter: string; at: string }[];
};

// ---- This week's club ranking ---------------------------------------------

// Clubs across the whole app, ranked by the average training a member
// logged this week (gym does not count), clubs of at least three only. It
// carries club names and nothing about any player: no names, no lists.
// The top ten, and the places of your own clubs. It starts again every
// Monday.
export const RANKING_MIN_MEMBERS = 3;
export const RANKING_TOP = 10;

export type RankingRow = { id: string; place: number; name: string; average: number; mine: boolean; members: number };

export function clubRanking(input: {
  clubs: { id: string; name: string; memberIds: string[] }[];
  weekMinutes: ReadonlyMap<string, number>; // profile id -> training this week
  myClubIds: ReadonlySet<string>;
}): RankingRow[] {
  const scored = input.clubs
    .filter((c) => c.memberIds.length >= RANKING_MIN_MEMBERS)
    .map((c) => ({
      id: c.id,
      name: c.name,
      average: Math.round(c.memberIds.reduce((s, id) => s + (input.weekMinutes.get(id) ?? 0), 0) / c.memberIds.length),
      mine: input.myClubIds.has(c.id),
      members: c.memberIds.length,
    }))
    .sort((x, y) => y.average - x.average || x.name.localeCompare(y.name) || x.id.localeCompare(y.id));
  // One place each, a tie broken by name, the same as the friends board.
  const rows = scored.map((c, i) => ({ ...c, place: i + 1 }));
  return rows.filter((r, i) => i < RANKING_TOP || r.mine);
}

// How many clubs are ranked at all this week ("#2 of 24 clubs").
export function rankedClubCount(clubs: { memberIds: string[] }[]): number {
  return clubs.filter((c) => c.memberIds.length >= RANKING_MIN_MEMBERS).length;
}

export type ClubRankingView = { rows: RankingRow[]; total: number };

// A club's place on the card and the club page: "#2" of N, or not ranked.
export function clubPlaceLine(place: number | null, total: number): { big: string; small: string } {
  if (place === null) return { big: "New", small: `Ranked at ${RANKING_MIN_MEMBERS} players` };
  return { big: `#${place}`, small: `of ${total} ${total === 1 ? "club" : "clubs"}` };
}

export const RANKING_TITLE = "This week's crew ranking";

// ---- The star -------------------------------------------------------------

// A gold star a coach gives a player ("a star on the crazy players").
// Given and taken back by a coach only; a player can never earn or ask
// for it. Shown next to their name wherever it appears.
export const STAR_LABEL = "Starred by the coaches";

// ---- Profile photos -------------------------------------------------------

// One profile photo a player may add, change or take off: square, a JPEG,
// small. It sits in the same private bucket as the posts, in the
// player's own folder, so deleting the account takes it with everything
// else. It is handed out only as a short-lived signed address, to the
// people who may open that player's profile: the player, their friends
// and the coaches (mayViewProfile). Initials stand in everywhere else.
export const AVATAR_EDGE = 512;
export const AVATAR_MAX_BYTES = 600_000;
export const AVATAR_MESSAGE = "We could not use that photo. Try another one.";

export function avatarPath(profileId: string, id: string): string | null {
  return UUID.test(profileId) && UUID.test(id) ? `${profileId}/avatar-${id}.jpg` : null;
}

export function ownsAvatarPath(path: string, profileId: string): boolean {
  const [folder, file, ...more] = path.split("/");
  const m = /^avatar-([0-9a-f-]{36})\.jpg$/.exec(file ?? "");
  return more.length === 0 && folder === profileId && UUID.test(folder) && Boolean(m) && UUID.test(m?.[1] ?? "");
}

// The middle square of a photo, the part a profile photo keeps.
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.max(0, Math.min(width, height));
  return { sx: Math.round((width - size) / 2), sy: Math.round((height - size) / 2), size };
}

// Who may be handed a player's profile photo: exactly who may open their
// profile (a findable player's photo is on their public card, Dec 7 2026).
// One rule, so the two can never drift apart.
export function mayViewAvatar(input: Parameters<typeof mayViewProfile>[0]): boolean {
  return mayViewProfile(input);
}

// ---- The profile's posts ----------------------------------------------------

// The grid on a profile: that player's photo posts the viewer may see,
// newest first. ALL TIME (Coach Yinka, Dec 5 2026: "when you click on
// someone's profile you should also see their all time posts"): the feed
// keeps its seven days, a profile does not. Who may see a post is the feed's
// rule otherwise: a friend or a clubmate the post's audience reaches, never
// a post you reported, never a removed one, never one dated after today.
export const GRID_MAX = 90;

export function mayViewProfilePhoto(post: PostRow, viewer: PhotoViewer, today: string): boolean {
  if (!hasPhoto(post)) return false;
  if (viewer.staff) return true;
  if (post.profile_id === viewer.id) return true;
  if (!reachesAsFriend(post, viewer) && !reachesAsClubmate(post, viewer) && !reachesAsPublic(post, viewer)) return false;
  if (viewer.reported.has(post.id)) return false;
  return post.trained_on <= today;
}
// at: when it was posted (Nov 30 2026: "add dates and times to the training photos")
export type GridPost = { id: string; day: string; at: string; minutes: number; kind: Kind; photoPath: string };
export type GridPostView = Omit<GridPost, "photoPath"> & { photoUrl: string; comments?: number }; // comments: how many this viewer sees (105)

export function profilePosts(rows: PostRow[], ownerId: string, viewer: PhotoViewer, today: string): GridPost[] {
  return rows
    .filter((r) => r.profile_id === ownerId && mayViewProfilePhoto(r, viewer, today))
    .sort((x, y) => y.created_at.localeCompare(x.created_at) || y.id.localeCompare(x.id))
    .slice(0, GRID_MAX)
    .map((r) => ({ id: r.id, day: r.trained_on, at: r.created_at, minutes: r.minutes, kind: r.kind, photoPath: r.photo_path as string }));
}

// ---- Club crests ------------------------------------------------------------

// Every club gets a crest: a shield with two characters, in one of six
// colour pairs picked from the club's id, so a club keeps its colours.
export type Crest = { letters: string; from: string; to: string; shield: string; ink: string };

export const CREST_COLOURS: ReadonlyArray<Omit<Crest, "letters">> = [
  { from: "#d4af37", to: "#7a6118", shield: "#000000", ink: "#d4af37" }, // gold
  { from: "#e8e4da", to: "#8d8a82", shield: "#000000", ink: "#e8e4da" }, // silver
  { from: "#2f6bd6", to: "#132d63", shield: "#ffffff", ink: "#132d63" }, // blue
  { from: "#c43d3d", to: "#5a1515", shield: "#ffffff", ink: "#5a1515" }, // red
  { from: "#2a9d6b", to: "#0f3f2a", shield: "#ffffff", ink: "#0f3f2a" }, // green
  { from: "#7b4fd0", to: "#2e1a5e", shield: "#ffffff", ink: "#2e1a5e" }, // purple
];

// "Strive Elite 5v5: Team 7" -> "T7", "5v5 Team 12" -> "12", "2010 Boys"
// -> "10", "Weak Foot Gang" -> "WF", "Pickup" -> "PI".
export function crestLetters(name: string): string {
  const numbered = /\bteam\s*(\d+)/i.exec(name);
  if (numbered) return numbered[1].length >= 2 ? numbered[1].slice(-2) : `T${numbered[1]}`;
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (/^\d{3,}$/.test(words[0])) return words[0].slice(-2);
  const lettered = words.filter((w) => /^\p{L}/u.test(w));
  if (lettered.length >= 2) return (lettered[0][0] + lettered[1][0]).toUpperCase();
  const one = lettered[0] ?? words[0];
  return one.slice(0, 2).toUpperCase();
}

// A small, stable hash of the club's id (FNV-1a), so the colour never
// changes when the club is renamed.
export function crestIndex(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % CREST_COLOURS.length;
}

export function crestOf(club: { id: string; name: string }): Crest {
  return { letters: crestLetters(club.name), ...CREST_COLOURS[crestIndex(club.id)] };
}

// ---- When a club member last trained ------------------------------------------

export function lastTrainedLabel(day: string | null | undefined, today: string): string {
  if (!day) return "No training yet";
  if (day === today) return "Trained today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  if (day > shiftDay(today, -7) && day < today) return DAY_NAMES[dayIndexOf(day)];
  return shortDate(day);
}

// ---- Blocking ---------------------------------------------------------

// A block is one-sided to make and two-sided in effect: once either of
// two players has blocked the other, they are not friends, they see
// nothing of each other, and the link can never make them friends again
// until the one who blocked takes it back.
export type Block = { blocker: string; blocked: string };

export function blockedEitherWay(blocks: Block[], x: string, y: string): boolean {
  return blocks.some(
    (b) => (b.blocker === x && b.blocked === y) || (b.blocker === y && b.blocked === x)
  );
}

// May these two become friends? Two different accounts, and no block
// between them in either direction.
export function canBefriend(x: string, y: string, blocks: Block[]): boolean {
  return friendPair(x, y) !== null && !blockedEitherWay(blocks, x, y);
}

export const BLOCKED_LINK_MESSAGE = "You cannot add this player.";

// ---- A post: a log with a photo ---------------------------------------

// A post is an entry of the log that carries a photo. The photo lives in
// a private bucket at <profile id>/<log id>.jpg and is only ever handed
// out as a short-lived signed address, to the people mayViewPhoto allows.
export const POST_BUCKET = "tracker-posts";
export const POST_URL_SECONDS = 15 * 60;
export const POST_MAX_EDGE = 1440; // the longest side, after the phone shrinks it
export const POST_JPEG_QUALITY = 0.8;
export const POST_MAX_BYTES = 3_000_000; // what the server will take
export const CAPTION_MAX = 80;
export const FEED_DAYS = 7;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function postPath(profileId: string, logId: string): string | null {
  return UUID.test(profileId) && UUID.test(logId) ? `${profileId}/${logId}.jpg` : null;
}

// A clock entry's start photo sits beside its finish photo (the post's own
// photo): <profile id>/start-<entry id>.jpg.
export function startPhotoPath(profileId: string, logId: string): string | null {
  return UUID.test(profileId) && UUID.test(logId) ? `${profileId}/start-${logId}.jpg` : null;
}

export function ownsStartPath(path: string, profileId: string): boolean {
  const [folder, file, ...more] = path.split("/");
  const m = /^start-([0-9a-f-]{36})\.jpg$/.exec(file ?? "");
  return more.length === 0 && folder === profileId && UUID.test(folder) && Boolean(m) && UUID.test(m?.[1] ?? "");
}

// Is this stored path this account's own photo? Anything that does not
// match the convention is nobody's.
export function ownsPostPath(path: string, profileId: string): boolean {
  const [folder, file, ...more] = path.split("/");
  return (
    more.length === 0 &&
    folder === profileId &&
    UUID.test(folder) &&
    /^[0-9a-f-]{36}\.jpg$/.test(file ?? "") &&
    UUID.test((file ?? "").slice(0, 36))
  );
}

// A JPEG starts FF D8 FF. The server takes nothing else.
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

// The smallest photo side we take: anything smaller is not a photo of
// training (and a tiny junk file must never open a friend's locked post).
export const PHOTO_MIN_EDGE = 64;

// A photo as we store it: a real JPEG, read marker by marker, with the
// parts that can carry where and when it was taken (Exif and XMP, IPTC,
// comments) taken out. The phone already re-draws the photo before it
// leaves, which drops them; this holds for anything sent to the server
// another way. null when the file is not a whole JPEG of a real size.
export function cleanJpeg(bytes: Uint8Array): Uint8Array | null {
  const n = bytes.length;
  if (n < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;
  let size: { width: number; height: number } | null = null;
  while (i < n) {
    if (bytes[i] !== 0xff) return null;
    while (i < n && bytes[i] === 0xff) i++;
    if (i >= n) return null;
    const marker = bytes[i];
    const start = i - 1;
    i++;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd8 || marker === 0xd9) return null; // nothing to show before the image data
    if (i + 2 > n) return null;
    const len = (bytes[i] << 8) | bytes[i + 1];
    if (len < 2 || i + len > n) return null;
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      if (len < 7) return null;
      size = { height: (bytes[i + 3] << 8) | bytes[i + 4], width: (bytes[i + 5] << 8) | bytes[i + 6] };
    }
    if (marker === 0xda) {
      if (!size || size.width < PHOTO_MIN_EDGE || size.height < PHOTO_MIN_EDGE) return null;
      // the image data runs to the end marker
      let end = n;
      while (end > i && !(bytes[end - 2] === 0xff && bytes[end - 1] === 0xd9)) end--;
      if (end <= i + len) return null;
      parts.push(bytes.subarray(start, end));
      const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
      let at = 0;
      for (const p of parts) {
        out.set(p, at);
        at += p.length;
      }
      return out;
    }
    const dropped = marker === 0xe1 || marker === 0xed || marker === 0xfe; // Exif/XMP, IPTC, comment
    if (!dropped) parts.push(bytes.subarray(start, i + len));
    i += len;
  }
  return null;
}

// The size a photo is shrunk to before it leaves the phone: the longest
// side at most POST_MAX_EDGE, the shape kept, never made bigger.
export function fitWithin(width: number, height: number, max = POST_MAX_EDGE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (!(long > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / long);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// The one-line note on a post: plain text, one line, 80 characters.
// Nothing typed is the same as no note.
export function cleanCaption(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, CAPTION_MAX) : null;
}

// The first day the feed shows: today and the six days before it.
export function feedSince(today: string): string {
  return shiftDay(today, -(FEED_DAYS - 1));
}

// One stored entry, as the feed rules read it.
export type PostRow = {
  id: string;
  profile_id: string;
  audience?: Audience | null; // who sees it (096); absent reads as "all"
  trained_on: string; // the New York day it was logged
  minutes: number;
  kind: Kind;
  created_at: string;
  photo_path: string | null;
  caption: string | null;
  removed_at: string | null; // a coach took the post down
  proof?: Proof | null; // how the time is known (training-clock.ts); absent reads as counted
  start_photo_path?: string | null; // a clock entry's start photo
  inset_corner?: string | null; // the small photo's corner (115)
  lead?: string | null; // which photo is big (115)
  quote_id?: string | null; // the quote on its card (115)
  quote_style?: unknown;
};

// TRAINING THAT COUNTS BEYOND THE PLAYER'S OWN WEEK: training (never gym)
// whose time was not simply typed in (training-clock.ts). Every sum for a
// board, a club or a matchup asks this.
export function onBoards(l: { kind: Kind; proof?: Proof | null }): boolean {
  return l.kind === "training" && countsOnBoards(l.proof);
}

const hasPhoto = (p: PostRow) => Boolean(p.photo_path) && !p.removed_at;

// THE FEED IS OPEN (Coach Yinka, Nov 30 2026: "make it so you can see
// friends post even if you haven't posted"). The BeReal lock, a friend's
// post from today hidden until you posted your own, is gone: a friend's
// post is open the moment it is up.
//
// Has this player posted a photo today? A log without a photo does not
// count, and neither does a post a coach took down. The screens use it to
// put the Start training button first until today's post is up.
export function postedPhotoToday(rows: PostRow[], viewerId: string, today: string): boolean {
  return rows.some((r) => r.profile_id === viewerId && r.trained_on === today && hasPhoto(r));
}

// WHO SEES A POST (Coach Yinka, Nov 30 2026): the player picks it on the
// post screen, one row, "Who sees it". Everyone is the default (Dec 10 2026).
// Stored on the post (096); a post from before it reads as "all". Only the
// photo's reach changes: the time still counts on the boards, a club's
// week and the matchup exactly as before.
//
// EVERYONE (Coach Yinka, Dec 10 2026: "you should be able to see profiles
// before even adding them ... feel more like Instagram and open"): a post
// for Everyone also shows on the player's profile to any player who opens
// it, while the account is findable and not private (private_account, 104).
// OPEN BY DEFAULT (his word, Dec 10 2026: "It should be open mainly. They
// should be default open"): Everyone is the stored "all", the choice every
// post had by default, so every post that is not Friends only or Clubs only
// is open, posts from before Dec 10 and from older builds included.
export const AUDIENCES = [
  { id: "all", label: "Everyone" },
  { id: "friends", label: "Friends only" },
  { id: "clubs", label: "Crews only" },
] as const;
export type Audience = (typeof AUDIENCES)[number]["id"];
// what a post that names no audience is: Everyone
export const DEFAULT_AUDIENCE: Audience = "all";
// what the post screen starts on
export const PICK_DEFAULT_AUDIENCE: Audience = "all";
export const AUDIENCE_ROW = "Who sees it";

// What the phone or the website sent: absent is the default, anything
// that is not one of the three is refused (null).
export function cleanAudience(raw: unknown): Audience | null {
  if (raw === undefined || raw === null || raw === "") return DEFAULT_AUDIENCE;
  return AUDIENCES.some((a) => a.id === raw) ? (raw as Audience) : null;
}
export function audienceOf(post: { audience?: string | null }): Audience {
  return post.audience === "friends" || post.audience === "clubs" ? post.audience : "all";
}
// The choices on the post screen: with no club, the two club choices
// reach the same people as Friends only, so they are left out.
export function audienceChoices(inClub: boolean): ReadonlyArray<(typeof AUDIENCES)[number]> {
  return inClub ? AUDIENCES : AUDIENCES.filter((a) => a.id === "all" || a.id === "friends");
}
export function audienceLabel(a: Audience): string {
  return AUDIENCES.find((x) => x.id === a)?.label ?? AUDIENCES[0].label;
}
export const reachesFriends = (a: Audience): boolean => a !== "clubs";
export const reachesClubs = (a: Audience): boolean => a !== "friends";

// WHO MAY BE HANDED A PHOTO. A post a coach took down is gone for
// everyone. A coach sees every other photo. The player who posted it
// sees their own. A friend sees it when it is for friends (Friends and
// clubs, or Friends only); a clubmate (a current member of a club the
// poster is in, with no block between the two) sees it when it is for
// clubs (Friends and clubs, or Clubs only). Either one only while it is
// in the feed (the last seven days) and only when they have not reported
// it. Nobody else, ever. Props, a profile's photos and a club's photos
// all ask this.
export type PhotoViewer = {
  id: string;
  staff: boolean; // a coach or the admin
  friendIds: ReadonlySet<string>;
  // the viewer's clubmates, blocks already taken out (tracker-server.ts
  // clubmatesOf); absent reads as none
  clubmateIds?: ReadonlySet<string>;
  unlocked: boolean;
  reported: ReadonlySet<string>; // post ids this viewer reported
  // owners whose Everyone posts any player may see on their profile
  // (findable, not private); absent reads as none. Never the feed.
  openOwnerIds?: ReadonlySet<string>;
};

// Does this post reach this viewer as a friend, or as a clubmate? (The
// owner and coaches are asked about before this.)
export function reachesAsFriend(post: PostRow, viewer: PhotoViewer): boolean {
  return viewer.friendIds.has(post.profile_id) && reachesFriends(audienceOf(post));
}
export function reachesAsClubmate(post: PostRow, viewer: PhotoViewer): boolean {
  return Boolean(viewer.clubmateIds?.has(post.profile_id)) && reachesClubs(audienceOf(post));
}
// Any other player, on the profile only: a post for Everyone from an owner
// whose posts are open (findable and not private; tracker-server.ts).
export function reachesAsPublic(post: PostRow, viewer: PhotoViewer): boolean {
  // EVERY POST IS PUBLIC (Coach Yinka, Dec 10 2026: "Make all posts
  // public"): whatever audience a post was given, it shows on an open
  // profile. Only a private account keeps its posts to friends and clubs.
  return Boolean(viewer.openOwnerIds?.has(post.profile_id));
}

export function mayViewPhoto(post: PostRow, viewer: PhotoViewer, today: string): boolean {
  if (!hasPhoto(post)) return false;
  if (viewer.staff) return true;
  if (post.profile_id === viewer.id) return true;
  if (!reachesAsFriend(post, viewer) && !reachesAsClubmate(post, viewer)) return false;
  if (viewer.reported.has(post.id)) return false;
  return post.trained_on >= feedSince(today) && post.trained_on <= today;
}

// Props: one tap from a friend who can see the post. Never on your own.
export function mayGiveProps(post: PostRow, viewer: PhotoViewer, today: string): boolean {
  return !viewer.staff && post.profile_id !== viewer.id && mayViewPhoto(post, viewer, today);
}

// A card of the feed. A locked card carries the friend's first name, the
// time and nothing else: no photo of the post, no note, no way to reach either (only the friend's profile photo).
export type OpenCard = {
  state: "open";
  id: string;
  ownerId: string;
  mine: boolean;
  name: string; // "Gary G.", or "You"
  first: string;
  initials: string;
  kind: Kind;
  minutes: number;
  timed: boolean; // false: the time was typed, not timed between two photos
  caption: string | null;
  day: string;
  createdAt: string;
  photoPath: string;
  startPhotoPath?: string | null; // the photo that started the clock
  // where the small photo sits and which photo is big, as the card had them (115)
  corner?: Corner;
  lead?: Lead;
  // the quote on its card (115), and the poster's short name the card shows
  quoteId?: string | null;
  quoteStyle?: QuoteStyle | null;
  cardName?: string;
  starred?: boolean;
  photo?: string | null; // the poster's profile photo
  // the Clubs feed: the club the poster shares with the viewer (the first
  // in the viewer's own club order), said in the post's header
  club?: string | null;
  // who the poster picked to see it (the player's own post only)
  audience?: Audience;
};
// A locked card says whose it is (a friend the viewer already has) and
// nothing about the post: no photo of it, no note.
export type LockedCard = {
  state: "locked";
  id: string;
  ownerId: string;
  photo?: string | null; // the friend's profile photo, never the post's
  first: string;
  initials: string;
  kind: Kind;
  minutes: number;
  timed: boolean;
};
export type FeedCard = OpenCard | LockedCard;

// TWO FEEDS on the Friends tab, like TikTok's Following and For You (Coach
// Yinka, Nov 30 2026). "friends": your friends' posts that are for
// friends, and your own when it is for friends. "clubs": your clubmates'
// posts that are for clubs, each saying the club, and your own when it is
// for clubs. A friend who is also a clubmate is in both, by what their
// post is for.
export type FeedKind = "friends" | "clubs";
export const FEED_TABS: { id: FeedKind; label: string }[] = [
  { id: "friends", label: "Friends" },
  { id: "clubs", label: "Crews" },
];

export function inFeed(r: PostRow, viewer: PhotoViewer, feed: FeedKind): boolean {
  const a = audienceOf(r);
  if (r.profile_id === viewer.id) return feed === "friends" ? reachesFriends(a) : reachesClubs(a);
  return feed === "friends" ? reachesAsFriend(r, viewer) : reachesAsClubmate(r, viewer);
}

// The feed: the last seven days, newest first. Only entries with a photo
// are cards. `clubOf`: the club named on a clubmate's post (and on your
// own) in the Clubs feed.
export function buildFeed(input: {
  rows: PostRow[];
  viewer: PhotoViewer;
  names: ReadonlyMap<string, string>; // profile id -> "Gary G."
  today: string;
  feed?: FeedKind;
  clubOf?: ReadonlyMap<string, string>; // profile id -> the club's name
}): FeedCard[] {
  const { rows, viewer, names, today } = input;
  const feed = input.feed ?? "friends";
  const since = feedSince(today);
  return rows
    .filter((r) => hasPhoto(r) && r.trained_on >= since && r.trained_on <= today)
    .filter((r) => inFeed(r, viewer, feed))
    .filter((r) => !viewer.reported.has(r.id))
    .sort((x, y) => y.created_at.localeCompare(x.created_at) || y.id.localeCompare(x.id))
    .map((r): FeedCard => {
      const mine = r.profile_id === viewer.id;
      const name = names.get(r.profile_id) ?? "A teammate";
      const first = firstNameOf(name);
      if (!mayViewPhoto(r, viewer, today)) {
        return {
          state: "locked",
          id: r.id,
          ownerId: r.profile_id,
          first,
          initials: initialsOf(name),
          kind: r.kind,
          minutes: r.minutes,
          timed: countsOnBoards(r.proof),
        };
      }
      return {
        state: "open",
        id: r.id,
        ownerId: r.profile_id,
        mine,
        name: mine ? "You" : name,
        first: mine ? "You" : first,
        initials: initialsOf(name),
        kind: r.kind,
        minutes: r.minutes,
        timed: countsOnBoards(r.proof),
        caption: r.caption,
        day: r.trained_on,
        createdAt: r.created_at,
        photoPath: r.photo_path as string,
        startPhotoPath: r.start_photo_path ?? null,
        ...(r.start_photo_path ? { corner: cleanCorner(r.inset_corner), lead: cleanLead(r.lead) } : {}),
        ...cardLookOf(r),
        cardName: name,
        ...(feed === "clubs" ? { club: input.clubOf?.get(r.profile_id) ?? null } : {}),
        ...(mine ? { audience: audienceOf(r) } : {}),
      };
    });
}

// The quote a post's card was made with, read back (115).
function cardLookOf(r: { quote_id?: string | null; quote_style?: unknown }): { quoteId?: string; quoteStyle?: QuoteStyle | null } {
  const l = cleanQuoteLook(r.quote_id ?? null, r.quote_style ?? null);
  return l.quoteId ? { quoteId: l.quoteId, quoteStyle: l.quoteStyle } : {};
}

// CLUB TIME ON YOUR OWN POST (Nov 30 2026): a small gold line under the
// player's own post when its time counted for a club this week, "+45m for
// Renegados FC this week". Only timed training counts for a club (the
// clock's rule, onBoards: never gym, never a typed length), and only a
// post from this week (Monday to Sunday). The club is the player's first.
export function clubTimeLine(
  post: { mine: boolean; kind: Kind; timed: boolean; minutes: number; day: string },
  club: string | null | undefined,
  today: string
): string | null {
  if (!post.mine || !club || post.kind !== "training" || !post.timed || !(post.minutes > 0)) return null;
  const { monday, sunday } = weekOf(today);
  if (post.day < monday || post.day > sunday) return null;
  return `+${fmtDuration(post.minutes)} for ${club} this week`;
}

// The row of faces: you, then the friends who trained today, then the
// rest. Lit when that person logged anything today, with or without a
// photo.
export type Face = {
  id: string;
  first: string;
  initials: string;
  you: boolean;
  active: boolean;
  starred?: boolean;
  photo?: string | null;
};

export function facesRow(input: {
  me: { id: string; name: string };
  friends: { id: string; name: string }[];
  activeToday: ReadonlySet<string>;
}): Face[] {
  const friends = input.friends
    .map((f) => ({
      id: f.id,
      first: firstNameOf(f.name),
      initials: initialsOf(f.name),
      you: false,
      active: input.activeToday.has(f.id),
    }))
    .sort((x, y) => Number(y.active) - Number(x.active) || x.first.localeCompare(y.first) || x.id.localeCompare(y.id));
  return [
    {
      id: input.me.id,
      first: "You",
      initials: initialsOf(input.me.name),
      you: true,
      active: input.activeToday.has(input.me.id),
    },
    ...friends,
  ];
}

// The big line on a locked card, and the line under it.
export function lockedHeadline(first: string, minutes: number, kind: Kind): string {
  const time = fmtDuration(minutes);
  return kind === "gym" ? `${first} was in the gym ${time} today` : `${first} trained ${time} today`;
}

// The same headline as the two lines the card sets it in, so it never
// breaks in the middle of the time: "Gary trained" / "1h 15m today".
export function lockedHeadlineLines(first: string, minutes: number, kind: Kind): [string, string] {
  const time = fmtDuration(minutes);
  return [kind === "gym" ? `${first} was in the gym` : `${first} trained`, `${time} today`];
}

export function friendsTrainedLine(friendsToday: number): string {
  return friendsToday === 1 ? "1 of your friends has trained today." : `${friendsToday} of your friends have trained today.`;
}

// "42 min ago", "2h ago", "Yesterday", "Mon, Nov 16". Today's posts count
// in minutes and hours; an earlier day is named.
export function timeSince(post: { day: string; createdAt: string }, nowMs: number, today: string): string {
  if (post.day === today) {
    const mins = Math.max(0, Math.floor((nowMs - new Date(post.createdAt).getTime()) / 60_000));
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }
  return post.day === shiftDay(today, -1) ? "Yesterday" : dayLabel(post.day);
}

// What the posting screen says before anything is sent, and the plain
// link under the button.
export const POST_RULES_LINE = "Photos of your training only. Your friends see them. Coaches can remove a post.";
// Who sees it (Nov 30 2026): a post is for friends and clubs unless the
// player picks otherwise. The website posts for both; the phone, for a
// player in a club, has the row to pick.
export const POST_RULES_ALL = "Photos of your training only. Your friends and your crews see them. Coaches can remove a post.";
export const POST_RULES_PICK = "Photos of your training only. Your post shows on your profile to any player, unless your account is private. Coaches can remove a post.";
export const NO_PHOTO_LINK = "Log it without a photo";
export const POST_REFUSED_PHOTO = "We could not read that photo. Take another one.";

// ---- Reporting a post -------------------------------------------------

export const REPORT_REASONS = [
  { id: "not_training", label: "It is not training" },
  { id: "inappropriate", label: "It is inappropriate" },
  { id: "bullying", label: "It is bullying" },
  { id: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

export function cleanReason(raw: unknown): ReportReason | null {
  return idIn(REPORT_REASONS, raw) ? raw : null;
}

// One reported post, waiting for a coach: the photo, who posted it, and
// every player who reported it with their reason.
export type ReportedPost = {
  log_id: string;
  poster: string;
  day: string;
  minutes: number;
  kind: Kind;
  caption: string | null;
  photoUrl: string | null; // a signed address, good for a few minutes
  reports: { reporter: string; reason: string; at: string }[];
};

// What a coach did with a reported post.
export const REPORT_ACTIONS = ["removed", "none"] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

// The one text the coaches get for a reported post. Plain, no sign-off.
export function reportText(poster: string, url: string): string {
  return `A photo ${poster} posted in the free app was reported. Look at it here: ${url}`;
}

// ---- Age --------------------------------------------------------------

// The free app is for players 13 and older. Asked as a birth month and
// year before anything else is typed. With only a month to go on, the
// birthday counts once its month is over, so nobody is let in early.
export const FREE_MIN_AGE = 13;
export const JOIN_AGE_COOKIE = "strive_join_young";
export const UNDER_AGE_TITLE = "13 and older";
export const UNDER_AGE_LINE =
  "The free app is for players 13 and older. A parent can reach us about coaching for a younger player.";
export const BIRTH_REQUIRED_MESSAGE = "Tell us the month and year you were born.";
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export type Birth = { month: number; year: number };

export function cleanBirth(input: { month?: unknown; year?: unknown }, today: string): Birth | null {
  const month = typeof input.month === "number" ? input.month : Number(input.month);
  const year = typeof input.year === "number" ? input.year : Number(input.year);
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(year) || year < thisYear - 100 || year > thisYear) return null;
  if (year === thisYear && month > thisMonth) return null;
  return { month, year };
}

// Whole years, counted as if the birthday were the last day of its month.
export function ageFromBirth(birth: Birth, today: string): number {
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  return thisYear - birth.year - (thisMonth > birth.month ? 0 : 1);
}

export function oldEnough(birth: Birth, today: string): boolean {
  return ageFromBirth(birth, today) >= FREE_MIN_AGE;
}

// The years offered on the join form, newest first.
export function birthYears(today: string): number[] {
  // never a list of "NaN": a date that cannot be read falls back to this year
  const read = Number(today.slice(0, 4));
  const thisYear = Number.isFinite(read) && read > 2000 ? read : new Date().getFullYear();
  const years: number[] = [];
  for (let i = 0; i < 80; i++) years.push(thisYear - 5 - i);
  return years;
}

// ---- The weekly card --------------------------------------------------

// Everything on the card: the time trained this week, the dates, the
// first name, and one small gym line when gym was logged this week. The
// wordmark and the handle are fixed. Nothing else.
export type CardFacts = { time: string; week: string; name: string; gym: string | null };
export const CARD_HANDLE = "@strivesoccerfc";

export function cardFacts(input: { fullName: string; logs: TrainingLog[]; today: string }): CardFacts {
  const week = weekProgress(input.logs, 0, input.today);
  return {
    time: fmtDuration(week.minutes),
    week: weekLabel(input.today),
    name: firstNameOf(input.fullName),
    gym: week.gymMinutes > 0 ? `Gym ${fmtDuration(week.gymMinutes)}` : null,
  };
}

// ---- The link a player shares -----------------------------------------

// Eight characters, none that can be misread (no 0, O, 1, I).
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const REFERRAL_CODE_LENGTH = 8;

// A secure random number in [0, 1), from the platform's own generator
// (Math.random can be predicted from codes a player has seen).
function secureRandom(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] / 0x100000000;
}

export function newReferralCode(random: () => number = secureRandom): string {
  let out = "";
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
    out += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  }
  return out;
}

// The code from a link, or null when it is not one. A bad code never
// stops anyone from joining; it is simply not counted.
export function cleanReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return new RegExp(`^[${CODE_ALPHABET}]{${REFERRAL_CODE_LENGTH}}$`).test(code) ? code : null;
}

export function joinLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/+$/, "")}/join?ref=${code}`;
}

// ---- Joining ----------------------------------------------------------

export const JOIN_CLOSED_MESSAGE = "Sign-up is not open yet. If you already have an account, sign in.";
export const JOIN_FIELDS_MESSAGE =
  "Enter your first and last name, your email, and a password of at least 8 characters.";

export type JoinFields = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
};

// Which sign-up screen a typed detail lives on, so a problem sends the
// person back to that screen with a line that names the detail.
export type JoinStep = "name" | "contact" | "password";
export type JoinProblem = { step: JoinStep; message: string };

type JoinInput = {
  firstName?: unknown;
  lastName?: unknown;
  email?: unknown;
  phone?: unknown;
  password?: unknown;
};

const joinText = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

// The first thing wrong with the typed details, in screen order, or null.
// The form runs it on each screen before Next; the server runs it again and
// sends the same answer back, so the two can never disagree.
//
// THE PHONE IS OPTIONAL FOR A FREE ACCOUNT (Coach Yinka, Dec 1 2026: "Drop
// any other unneeded friction from the sign up ... we want people to get
// on, add friends enjoy the free"). The free app has no coach and texts
// nobody, so joining free never asks for a phone; one typed anyway is
// still checked. Strive Elite's own sign-up (lib/elite/pro.ts) keeps the
// phone: its training texts go there. `phone: "optional"` is the free one.
export function joinProblem(input: JoinInput, only?: JoinStep, opts: { phone?: "required" | "optional"; lastName?: "required" | "optional" } = {}): JoinProblem | null {
  const check = (step: JoinStep) => !only || only === step;
  if (check("name")) {
    const first = joinText(input.firstName);
    const last = joinText(input.lastName);
    if (!first && opts.lastName === "optional") return { step: "name", message: "Enter the player's first name." };
    if (!first || (!last && opts.lastName !== "optional")) return { step: "name", message: "Enter your first and last name." };
    if (first.length > 60 || last.length > 60)
      return { step: "name", message: "Your first and last name can be 60 letters each at most." };
  }
  if (check("contact")) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(joinText(input.email).toLowerCase()))
      return { step: "contact", message: "That email doesn't look right. Check it and try again." };
    const digits = joinText(input.phone).replace(/\D/g, "").length;
    const optional = opts.phone === "optional" && digits === 0;
    if (!optional && digits < 10)
      return { step: "contact", message: "Enter a phone number with the area code, 10 digits." };
  }
  if (check("password")) {
    const password = typeof input.password === "string" ? input.password : "";
    if (password.length < 8) return { step: "password", message: "Your password needs at least 8 characters." };
  }
  return null;
}

export function cleanJoin(input: JoinInput, opts: { phone?: "required" | "optional"; lastName?: "required" | "optional" } = {}): JoinFields | null {
  if (joinProblem(input, undefined, opts)) return null;
  return {
    firstName: joinText(input.firstName),
    lastName: joinText(input.lastName),
    email: joinText(input.email).toLowerCase(),
    phone: joinText(input.phone),
    password: input.password as string,
  };
}

// The free app's set-up is finished: a weekly target is set and at least
// one training day is picked (the answers behind them are stored with it).
export function setUpDone(t: {
  quiz_done_at?: string | null;
  target_minutes?: number | null;
  plan_days?: readonly number[] | null;
}): boolean {
  return Boolean(t.quiz_done_at && t.target_minutes && (t.plan_days ?? []).length > 0);
}

// ---- Where a signed-in person belongs ---------------------------------

// One rule for the front door, the member shell and the Account page.
// Staff go to the coach side. A member (a player record exists) goes to
// the member app and never sees the free log. A free account goes to the
// log and never sees the member app. A player with neither waits on the
// member side, where the "Almost there" screen is.
export const FREE_HOME = "/log"; // the Friends tab: today, and the feed
export const FREE_WEEK = "/log/week"; // the My week tab
export const FREE_QUIZ = "/log/quiz";
export const FREE_DAYS = "/log/days";
export const FREE_SETTINGS = "/log/settings"; // a free account's Settings (the mock, screen 11)

// A signed-in free account that opens a teammate's link is sent to its
// week with the code along, where one sheet asks before anything is added.
export function friendAskPath(code: string): string {
  return `${FREE_HOME}?friend=${code}`;
}

// Where a free account opens: the week, or the set-up (four questions, a
// target, the days) when it has not been finished yet. Sign-in, the front door and a brand-new
// account all use this, so getting there is a single redirect.
export function freeLanding(quizDone: boolean): string {
  return quizDone ? FREE_HOME : FREE_QUIZ;
}

export function homeFor(input: {
  role: Role;
  hasPlayer: boolean;
  // The free account behind this login, when there is one.
  tracker: { quizDone: boolean } | null;
}): string {
  if (input.role === "coach" || input.role === "admin") return "/coach";
  if (input.hasPlayer) return "/dashboard";
  return input.tracker ? freeLanding(input.tracker.quizDone) : "/dashboard";
}

// The one line at the bottom of the log about the coached program links
// to the public page about it. That page is never opened inside the App
// Store app, so there the line is not drawn at all.
export const PROGRAM_PAGE = "/demo";
export function programLink(inApp: boolean): string | null {
  return inApp ? null : PROGRAM_PAGE;
}

// An invite for an email that already holds a free account cannot make a
// second account, and there is no button yet that turns one into a
// membership. So the answer says what is true and who can sort it out.
export const FREE_ACCOUNT_EXISTS_MESSAGE =
  "This email already has a free training log account, so the invite cannot create a second one. Tell your coach and we will move you over.";

// What a free account agrees to, in plain lines above the two boxes (the
// boxes themselves are the same as every account's: lib/elite/legal.ts).
// Written to the player, about what a free account actually stores.
// The first box on free sign-up. A 13 to 17 year old may agree on their
// own (Coach Yinka, Nov 20 2026), with the line that a parent should
// review; the members' box ("I am the parent, or 18 or older") is not true
// for them, so it is never shown here.
export const FREE_AGE_STATEMENT = "I am 13 or older.";

export const FREE_AGREEMENT_POINTS: string[] = [
  "The free app is for players 13 and older.",
  "Under 18? A parent or guardian should review these terms with you.",
  "We store your profile, the month and year you were born, your quiz answers, the days you plan to train, the training you log and the photos you post.",
  "The friends you added see your first name, last initial, your training time and the photos you post. So do our coaches.",
  "You can report a post or block a player. We can remove a post.",
  // 077 (Nov 22 2026): club sessions and games are organized by players.
  // LEGAL_VERSION is not bumped for it, as on Nov 20: it is free-app
  // conduct, and every captain and player also accepts it on its own
  // one-time sheet before planning or saying they're in.
  "Crew sessions and games in the app are organized by players, not by Strive. Strive provides the app only and does not run, supervise or insure them. You take part at your own risk, and a parent or guardian should know where a player under 18 is playing.",
  "Some of that information is handled by the service providers named in the Privacy Policy.",
  "A coach may text or call the number you give us. Message and data rates may apply. Reply STOP to any text to end them.",
];

// ---- Props on a post: who gave them (the film, Nov 21 2026; built Nov 29) --

// "You, Diego and 4 others" beside the Props button. `by` is the first names
// of the viewer's own friends who gave props, newest first (the server
// never names anyone else); `on` is whether the viewer gave props; `count`
// is everyone. Two names at most, then the rest as a number. Nothing given
// yet: no line.
export function propsWho(o: { on: boolean; count: number; by: readonly string[] }): string | null {
  const count = Math.max(0, Math.round(o.count));
  if (count === 0) return null;
  const names = [...(o.on ? ["You"] : []), ...o.by].slice(0, 2);
  if (names.length === 0) return count === 1 ? "1 prop" : `${count} props`;
  const others = Math.max(0, count - names.length);
  if (others === 0) return names.length === 2 ? `${names[0]} and ${names[1]}` : names[0];
  return `${names.join(", ")} and ${others} ${others === 1 ? "other" : "others"}`;
}

// A friend who gave props, as the row of faces shows them. `name` is the
// short name ("Diego R.") for the full list a tap on the props row opens.
export type PropsGiver = { id: string; first: string; photo: string | null; name?: string };
export const PROPS_FACES = 2;
// Everyone who gave props (Coach Yinka, Dec 4 2026: "make it so you can see
// exactly who gives props on your post"): the feed sends every giver the
// viewer may see, newest first, up to this many; the row still shows two
// faces and a tap opens the whole list.
export const PROPS_LIST_MAX = 50;

// The line at the top of the props list. A giver the viewer may not see
// (no longer a friend or a clubmate) is counted, never named.
export function propsListLine(count: number, shown: number, mine: boolean, first: string): string {
  const n = Math.max(0, Math.round(count));
  const head = mine ? (n === 1 ? "1 friend gave you props" : `${n} friends gave you props`) : n === 1 ? `1 prop on ${first}'s post` : `${n} props on ${first}'s post`;
  const hidden = Math.max(0, n - shown);
  return hidden > 0 ? `${head}. ${hidden === 1 ? "1 is" : `${hidden} are`} not on your friends list.` : `${head}.`;
}

