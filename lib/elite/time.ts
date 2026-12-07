// Strive Elite time model - everything runs on Virginia time
// (America/New_York). A training week is Monday→Sunday NY; new weeks
// unlock Monday morning. These helpers are the single source of truth for
// week math so "week 3" always means the player's third real week.

const NY = "America/New_York";

// A moment's date in NY as YYYY-MM-DD. Built from its parts, never from a
// locale's own date format: on some iPhones "en-CA" does not come back as
// YYYY-MM-DD, and the join screen's years then read "NaN" (Dec 7 2026,
// a player's screenshot). Falls back to a fixed NY offset if the phone's
// Intl cannot name the parts.
export function nyDayOf(at: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const day = `${get("year")}-${get("month")}-${get("day")}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  } catch {
    // fall through
  }
  return new Date(at.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

// Today's date in NY as YYYY-MM-DD.
export function nyToday(): string {
  return nyDayOf(new Date());
}

// 0 = Monday … 6 = Sunday, for a YYYY-MM-DD date string.
function mondayIndex(day: string): number {
  // Date-only strings parse as UTC midnight; getUTCDay is then exact.
  const js = new Date(day + "T00:00:00Z").getUTCDay(); // 0=Sun..6=Sat
  return (js + 6) % 7;
}

export function shiftDay(day: string, delta: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

// The Monday (YYYY-MM-DD) of the current NY week, optionally offset.
export function mondayOfWeekNY(offsetWeeks = 0): string {
  const today = nyToday();
  return shiftDay(today, -mondayIndex(today) + offsetWeeks * 7);
}

// Next Monday strictly after today (if today IS Monday, the following one).
export function nextMondayNY(): string {
  return mondayOfWeekNY(1);
}

// Unlock instant for a given NY Monday: 10:00 UTC = 6am EDT / 5am EST -
// always early Monday morning in Virginia, year-round, no DST math.
export function unlockInstant(monday: string): string {
  return `${monday}T10:00:00.000Z`;
}

// Which week number (1-based) is live for a program that started on
// week1_monday. Before the start date, week 1.
export function liveWeekNumber(week1Monday: string | null | undefined): number {
  if (!week1Monday) return 1;
  const thisMonday = mondayOfWeekNY(0);
  const ms =
    new Date(thisMonday + "T00:00:00Z").getTime() -
    new Date(week1Monday + "T00:00:00Z").getTime();
  const weeks = Math.floor(ms / (7 * 864e5));
  return Math.max(1, weeks + 1);
}

// THE way to get a player's live week: always derived from the calendar
// via week1_monday. The stored current_week is only a fallback for players
// whose program clock was never anchored (no first plan yet, demo data).
export function liveWeekFor(
  week1Monday: string | null | undefined,
  storedWeek: number | null | undefined
): number {
  return week1Monday
    ? liveWeekNumber(week1Monday)
    : Math.max(1, storedWeek ?? 1);
}

// Day of the NY training week: 1 = Monday … 7 = Sunday.
export function nyDayNumber(): number {
  return mondayIndex(nyToday()) + 1;
}

// Short human date for a Monday, e.g. "Mon, Aug 24".
export function fmtMonday(monday: string): string {
  return new Date(monday + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: NY,
  });
}

// Program month from the live week: weeks 1-4 → month 1, 5-8 → month 2…
export function monthFromWeek(week: number): number {
  return Math.floor((Math.max(1, week) - 1) / 4) + 1;
}

// Current hour (0-23) in NY. Lets a cron that fires at a fixed UTC hour
// decide for itself whether it's the right local hour - which is how the
// plan builder and digest stay DST-proof with no schedule flip in Nov/Mar.
export function nyHour(): number {
  return Number(
    new Date().toLocaleString("en-US", { timeZone: NY, hour: "numeric", hour12: false })
  ) % 24;
}

// Sunday in NY: the eve of a new training week. Anything built today is
// for the week that starts tomorrow, never for the week ending tonight.
export function isSundayEveNY(): boolean {
  return nyDayNumber() === 7;
}
