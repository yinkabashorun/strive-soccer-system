// THE WEEKLY TOP-5 POST for Strive's Instagram (Coach Yinka, Dec 14 2026:
// "the top 5 players and their times ... more picture oriented").
//
// Only a player who turned on "Feature me on Strive's Instagram" in
// Settings (migration 106) is ever on it. The ranking is the board's own
// rule: timed training only (typed time never counts), training not gym,
// a removed post counts for nothing, players only (never a coach account
// with role coach or admin). Pure: no database, no clock.
import { shiftDay } from "./time";
import { weekOf, shortName } from "./tracker";

export const LEADERBOARD_POST_SIZE = 5;
// how many the check list shows, so the coaches see who is just outside
export const LEADERBOARD_CHECK_SIZE = 10;


export type LeaderboardEntry = { id: string; fullName: string; username: string | null; minutes: number; role: string; featured: boolean };
export type LeaderboardRow = { rank: number; id: string; name: string; username: string | null; minutes: number; featured: boolean };

// The week the post is about: by default the last full week (Monday to
// Sunday) before today, since it goes up on Monday. "current" is this week
// so far. A day given picks the week that day is in.
export function postWeek(today: string, asked: string | null | undefined): { monday: string; sunday: string } {
  if (asked === "current") return weekOf(today);
  if (asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today) return weekOf(asked);
  return weekOf(shiftDay(weekOf(today).monday, -7));
}

// Everyone with time, players only, most first; a tie keeps one order by
// name so the post never flips between two reads.
export function rankAll(entries: readonly LeaderboardEntry[]): LeaderboardRow[] {
  return entries
    .filter((e) => e.minutes > 0 && e.role === "player")
    .sort((a, b) => b.minutes - a.minutes || a.fullName.localeCompare(b.fullName))
    .map((e, i) => ({ rank: i + 1, id: e.id, name: shortName(e.fullName) || "Player", username: e.username, minutes: e.minutes, featured: e.featured }));
}

// The post itself: the top featured players, numbered 1 to 5 among
// themselves (a player who said no is left out, never shown as a gap).
export function postRows(entries: readonly LeaderboardEntry[], size: number = LEADERBOARD_POST_SIZE): LeaderboardRow[] {
  return rankAll(entries)
    .filter((r) => r.featured)
    .slice(0, size)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

// "7h 28m", "45m", "2h"
export function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "Dec 7 to 13", "Dec 28 to Jan 3"
export function weekLabel(week: { monday: string; sunday: string }): string {
  const [, m1, d1] = week.monday.split("-").map(Number);
  const [, m2, d2] = week.sunday.split("-").map(Number);
  return m1 === m2 ? `${MONTHS[m1 - 1]} ${d1} to ${d2}` : `${MONTHS[m1 - 1]} ${d1} to ${MONTHS[m2 - 1]} ${d2}`;
}
