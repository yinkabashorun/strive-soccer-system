// COACH-ASSIGNED DRILLS FOR A TEAM (Coach Yinka, Dec 27 2026: "Coaches can
// assign drills from the drill bank or they can record their own"). Step 1:
// drills from the drill bank. The pure rules and every word, shared by the
// server and the iPhone app (@shared/team-drills).
//
// THE SHAPE (migration 117):
//   A team's coach (elite_club_coaches, 102) or its club director (103)
//   picks up to TEAM_DRILLS_MAX filmed drills from the drill bank for this
//   week (Monday to Sunday, New York) and puts them in order. The coach can
//   change them during the week; a drill taken off keeps who finished it,
//   it simply stops being one of this week's drills.
//   ONLY OFFICIAL TEAMS (club_type 'team'). A crew never has team drills.
//   Every player on the team sees them at the top of Train, free (no
//   payment yet), runs them one at a time with the clip and the sets, and
//   taps Done. Each drill's real time (the drill clock, capped like a
//   session's) is kept.
//   Finishing every drill of the week puts the real minutes on the
//   player's week ONCE (one entry per player, team and week, timed proof),
//   so the friends board, the club race and the team's numbers count it.
//   Never while a training clock is running: the clock counts that time.
//   The coach sees, per drill, how many players finished it, and per
//   player "4 of 5"; never a photo or a post (the 102 rule).
//   NO notification is sent (volume is his word).
import { firstNameOf, weekOf } from "./tracker";
import { cappedSeconds, creditedMinutes, fmtDuration } from "./time-trained";

// ---- The numbers ----------------------------------------------------------------

export const TEAM_DRILLS_MAX = 8; // drills a team a week (my default, his to change)

export function teamDrillsWeek(today: string): string {
  return weekOf(today).monday;
}

// The ids a coach sends: unique uuids, in order, at most TEAM_DRILLS_MAX.
// null: not a list, a bad id, or too many.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function cleanDrillPick(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== "string" || !UUID_RE.test(v)) return null;
    const id = v.toLowerCase();
    if (!out.includes(id)) out.push(id);
  }
  return out.length <= TEAM_DRILLS_MAX ? out : null;
}

// What changes when a coach saves a new list against the rows already
// there this week: rows to take off, rows to bring back or reorder, drills
// to add. Pure.
export type TeamDrillRow = { id: string; drill_id: string; sort: number; removed_at: string | null };
export function planTeamDrills(
  existing: readonly TeamDrillRow[],
  picked: readonly string[]
): { remove: string[]; keep: { id: string; sort: number }[]; add: { drill_id: string; sort: number }[] } {
  const byDrill = new Map(existing.map((r) => [r.drill_id, r]));
  const keep: { id: string; sort: number }[] = [];
  const add: { drill_id: string; sort: number }[] = [];
  picked.forEach((drillId, i) => {
    const row = byDrill.get(drillId);
    if (row) keep.push({ id: row.id, sort: i });
    else add.push({ drill_id: drillId, sort: i });
  });
  const remove = existing.filter((r) => !r.removed_at && !picked.includes(r.drill_id)).map((r) => r.id);
  return { remove, keep, add };
}

// The seconds a Done carries, capped by the drill's minutes (the session's
// own rule).
export function doneSeconds(seconds: unknown, minutes: number): number | null {
  return cappedSeconds(seconds, minutes);
}

// The minutes a finished week of team drills puts on the player's week:
// only when every one of this week's drills is done, and only real time.
// null: not finished, or nothing to add.
export const TEAM_DRILLS_LOG_MAX = 300; // a logged entry holds 1 to 300 minutes (069)
export function teamDrillsLogMinutes(
  drills: readonly { id: string; minutes: number }[],
  done: ReadonlyMap<string, number | null>
): number | null {
  if (drills.length === 0 || drills.some((d) => !done.has(d.id))) return null;
  const minutes = drills.reduce(
    (sum, d) => sum + creditedMinutes({ completed: true, actual_seconds: done.get(d.id) ?? 0, duration_min: d.minutes }),
    0
  );
  return minutes >= 1 ? Math.min(TEAM_DRILLS_LOG_MAX, minutes) : null;
}

// ---- What the phone is sent -------------------------------------------------------

export type AppTeamDrill = {
  id: string; // the team's row for this drill this week
  drillId: string;
  title: string;
  minutes: number;
  reps: string;
  how: string;
  cues: string;
  poster: string | null;
  video: string | null;
  done: boolean;
};

// A player's card on Train.
export type AppTeamDrills = {
  teamId: string;
  teamName: string;
  header: string; // "From Coach Mike"
  line: string; // "2 of 5 done"
  doneCount: number;
  drills: AppTeamDrill[];
};

// What the coach sees of one week.
export type AppTeamDrillsCoach = {
  teamId: string;
  teamName: string;
  week: string;
  line: string; // "3 of 12 players did all the drills"
  allCount: number;
  players: number;
  drills: (Omit<AppTeamDrill, "done"> & { finished: number })[];
  rows: { id: string; name: string; photo: string | null; done: number; total: number; all: boolean; line: string }[];
};

// ---- Every word ------------------------------------------------------------------

export const TEAM_DRILLS_WORDS = {
  // the coach
  title: "This week's drills",
  coachRow: "This week's drills",
  coachNone: "Pick drills from the drill bank for your players this week.",
  coachLine: "Your players see these drills at the top of Train. Up to 8 a week.",
  add: "Add drills",
  save: "Save this week's drills",
  saved: "Saved. Your players see these drills on Train.",
  pickTitle: "Pick drills",
  pickSearch: "Search drills",
  tooMany: `You can pick up to ${TEAM_DRILLS_MAX} drills a week.`,
  noneYet: "No drills picked for this week yet.",
  remove: "Take off",
  finished: (n: number, of: number) => `${n} of ${of} finished`,
  // the player
  start: "Start",
  keepGoing: "Keep going",
  allDone: "All done",
  finishTitle: "Coach's drills done",
  finishBack: "Back to Train",
  clockRunning: "Your clock is running. Your time counts once, on your clock.",
  timeLine: "Your time goes on your week when every drill is done.",
  gone: "These drills aren't here any more.",
  notReady: "Team drills aren't switched on yet.",
  notCoach: "Only the team's coach can pick its drills.",
  badPick: "Some of those drills aren't in the drill bank any more. Pick again.",
} as const;

export function teamDrillsHeader(coachFullName: string): string {
  const first = firstNameOf(coachFullName);
  return first ? `From Coach ${first}` : "From your coach";
}

export function doneLine(done: number, total: number): string {
  return done >= total && total > 0 ? TEAM_DRILLS_WORDS.allDone : `${done} of ${total} done`;
}

export function allDrillsLine(all: number, players: number): string {
  if (players === 0) return "No players on the team yet.";
  return `${all} of ${players} ${players === 1 ? "player" : "players"} did all the drills`;
}

export function finishLine(minutes: number): string {
  return minutes >= 1 ? `+${fmtDuration(minutes)} on your week` : "Your coach sees every drill you did.";
}
