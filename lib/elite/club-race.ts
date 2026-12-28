// THE WEEKLY CLUB RACE (Coach Yinka, Dec 25 2026, after Clash Royale's
// clan River Race): the pure rules. Replaces the one-on-one matchup
// (club-matchups.ts, migration 083) once migration 114 is applied.
//
//   WHO      clubs that have not ended with at least RACE_MIN_PLAYERS
//            members, as the matchup
//   RACES    clubs race in groups of RACE_SIZE (5). A league's leftover
//            makes the groups even: 6 clubs are two races of 3, 7 are 4
//            and 3. A group of RACE_MIN_CLUBS (2) still races; one club
//            alone has no race that week.
//   LEAGUES  Bronze, Silver, Gold, Diamond, Champion (1 to 5). A new club
//            starts in Bronze. Each week the top 2 of a race of 5 move up
//            and last place drops; a smaller race moves its 1st up and its
//            last down. Never below Bronze, never above Champion. A club
//            with no training that week never moves up.
//   DRAW     "an algorithm of locality and aura level": clubs are drawn
//            within their own league (a league with fewer than
//            RACE_MIN_LEAGUE clubs joins the league below it, the lowest
//            joins the one above). In a pool the clubs are sorted by club
//            aura, the first not yet placed is the seed, and it takes the
//            clubs closest to it in aura and in miles (cost below). The same
//            clubs give the same races, every time.
//   GROUPS   teams of a club (103) race only teams of their own club; crews
//            race crews (as the matchup since Dec 8 2026).
//   SCORE    the matchup's own: training minutes that week (gym never
//            counts, typed time never counts), split by the players the club
//            had when the race was drawn (club-matchups.ts sideMinutes,
//            perPlayerMinutes). Equal to the minute shares a place.
//   RESULT   decided once, after Sunday ends in New York; stored, never
//            worked out again. 1st place with any training "won the week":
//            the champs-of-the-week notice and mark, as before.
//
// Every number is a constant here, one line each, for the owner to change.
// The words are in club-race-words.ts.
import { fmtDuration } from "./time-trained";
import { shiftDay } from "./time";
import { RANKING_MIN_MEMBERS } from "./tracker";
import { milesBetween, type LatLng } from "./suggestions";
import { perPlayerMinutes, sideMinutes, type MatchupLog, type MatchupView } from "./club-matchups";
import {
  RACE_NONE_LINE,
  RACE_SOON_LINE,
  leagueName,
  raceCardLine,
  raceDownLine,
  raceRecordLine,
  raceResultLine,
  raceSmallLine,
  raceStandingLine,
  raceNotStartedLine,
  raceUpLine,
} from "./club-race-words";

// ---- The numbers (the owner may change any of these) ------------------------

export const RACE_SIZE = 5; // clubs in a full race
export const RACE_MIN_CLUBS = 2; // fewest clubs that still race
export const RACE_MIN_LEAGUE = 3; // a league with fewer clubs joins the next one
export const RACE_MIN_PLAYERS = RANKING_MIN_MEMBERS; // players a club needs to race (3)
export const LEAGUE_MIN = 1; // Bronze
export const LEAGUE_MAX = 5; // Champion
export const START_LEAGUE = LEAGUE_MIN;
export const UP_PLACES_FULL = 2; // places that move up in a race of RACE_SIZE
export const UP_PLACES_SMALL = 1; // in a race of fewer clubs
// The draw's cost between two clubs: one club aura level apart costs as much
// as MILES_PER_AURA_POINT miles apart.
export const AURA_WEIGHT = 1;
export const MILES_PER_AURA_POINT = 50;
// a club with no zip among its players is treated as this far from anyone
export const NO_LOCATION_MILES = 500;
// a club with no aura yet (nobody has trained) counts as level 1
export const NO_AURA_LEVEL = 1;
export const TOP_CLUBS_MAX = 10;

export type Move = -1 | 0 | 1;

export function cleanLeague(n: unknown): number {
  const v = typeof n === "number" ? Math.round(n) : Number(n);
  return Number.isFinite(v) ? Math.min(LEAGUE_MAX, Math.max(LEAGUE_MIN, v)) : START_LEAGUE;
}

// ---- Club aura and where a club is ------------------------------------------

// The average of the members' aura levels, to one decimal place. null when
// the club has no players to average.
export function clubAura(levels: number[]): number | null {
  const ok = levels.filter((l) => Number.isFinite(l) && l > 0);
  if (ok.length === 0) return null;
  return Math.round((ok.reduce((s, l) => s + l, 0) / ok.length) * 10) / 10;
}
// What a player sees: a whole level ("Club Aura 4").
export function clubAuraLevel(aura: number | null): number {
  return Math.max(1, Math.round(aura ?? NO_AURA_LEVEL));
}

// The middle of the members' map points (only members with a zip). null
// with none.
export function clubPoint(points: (LatLng | null | undefined)[]): LatLng | null {
  const ok = points.filter((p): p is LatLng => Boolean(p) && Number.isFinite(p!.lat) && Number.isFinite(p!.lng));
  if (ok.length === 0) return null;
  return { lat: ok.reduce((s, p) => s + p.lat, 0) / ok.length, lng: ok.reduce((s, p) => s + p.lng, 0) / ok.length };
}

// The state most of the club's players are in (a tie goes to the first by
// name). null when no member has a zip.
export function clubState(states: (string | null | undefined)[]): string | null {
  const count = new Map<string, number>();
  for (const s of states) if (s) count.set(s, (count.get(s) ?? 0) + 1);
  let best: string | null = null;
  for (const [s, n] of [...count.entries()].sort((a, b) => a[0].localeCompare(b[0]))) if (!best || n > count.get(best)!) best = s;
  return best;
}

// ---- The draw ----------------------------------------------------------------

export type DrawClub = { id: string; league: number; aura: number | null; at: LatLng | null; group?: string | null };

export function drawCost(a: DrawClub, b: DrawClub): number {
  const aura = Math.abs((a.aura ?? NO_AURA_LEVEL) - (b.aura ?? NO_AURA_LEVEL)) * AURA_WEIGHT;
  const miles = a.at && b.at ? milesBetween(a.at, b.at) : NO_LOCATION_MILES;
  return aura + miles / MILES_PER_AURA_POINT;
}

// The sizes of the races `n` clubs make: as many races of RACE_SIZE as fit,
// evened out so no race is short by more than one. [] below RACE_MIN_CLUBS.
export function raceSizes(n: number): number[] {
  if (n < RACE_MIN_CLUBS) return [];
  const races = Math.ceil(n / RACE_SIZE);
  const base = Math.floor(n / races);
  const extra = n % races;
  return Array.from({ length: races }, (_, i) => base + (i < extra ? 1 : 0));
}

// The pools a group's clubs are drawn in: one a league, highest first; a
// league with fewer than RACE_MIN_LEAGUE clubs joins the league below it,
// and a pool still too small at the bottom joins the pool above.
export function leaguePools(clubs: DrawClub[]): DrawClub[][] {
  const pools: DrawClub[][] = [];
  let carry: DrawClub[] = [];
  for (let league = LEAGUE_MAX; league >= LEAGUE_MIN; league--) {
    const pool = [...carry, ...clubs.filter((c) => cleanLeague(c.league) === league)];
    if (pool.length >= RACE_MIN_LEAGUE) {
      pools.push(pool);
      carry = [];
    } else carry = pool;
  }
  if (carry.length) {
    if (pools.length) pools[pools.length - 1].push(...carry);
    else pools.push(carry);
  }
  return pools;
}

export type DrawnRace = { id: string; group: string; league: number; clubs: string[] };
export type RaceDraw = { races: DrawnRace[]; alone: string[] };

const byAura = (a: DrawClub, b: DrawClub) => (b.aura ?? NO_AURA_LEVEL) - (a.aura ?? NO_AURA_LEVEL) || a.id.localeCompare(b.id);

// This week's races. The same clubs give the same races; a race's id is
// made from the week, its group and its seed club, so a second run makes
// the same ids.
export function drawRaces(input: { clubs: DrawClub[]; monday: string }): RaceDraw {
  const groups = new Map<string, DrawClub[]>();
  for (const c of input.clubs) {
    const key = c.group ?? "";
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const races: DrawnRace[] = [];
  const alone: string[] = [];
  for (const key of [...groups.keys()].sort()) {
    for (const pool of leaguePools(groups.get(key)!)) {
      const sizes = raceSizes(pool.length);
      if (sizes.length === 0) {
        alone.push(...pool.map((c) => c.id));
        continue;
      }
      const free = [...pool].sort(byAura);
      for (const size of sizes) {
        const seed = free.shift()!;
        const picked: DrawClub[] = [seed];
        while (picked.length < size && free.length) {
          let best = 0;
          for (let i = 1; i < free.length; i++) {
            const d = drawCost(seed, free[i]) - drawCost(seed, free[best]);
            if (d < 0 || (d === 0 && free[i].id < free[best].id)) best = i;
          }
          picked.push(free.splice(best, 1)[0]);
        }
        races.push({
          id: `${input.monday}:${key || "crews"}:${seed.id}`,
          group: key,
          league: Math.max(...picked.map((c) => cleanLeague(c.league))),
          clubs: picked.map((c) => c.id).sort(),
        });
      }
    }
  }
  return { races, alone: alone.sort() };
}

// ---- One club's entry in one week's race, as stored (114) -------------------

export type RaceEntry = {
  week_monday: string;
  club_id: string;
  race_id: string;
  league: number; // the club's league during this race
  roster: string[]; // its players when the race was drawn
  aura: number | null; // its club aura when drawn
  minutes: number | null;
  players: number | null;
  place: number | null;
  move: Move | null;
  decided_at: string | null;
};

export function entryRows(input: {
  draw: RaceDraw;
  monday: string;
  clubs: DrawClub[];
  rosterOf: (clubId: string) => string[];
}): RaceEntry[] {
  const by = new Map(input.clubs.map((c) => [c.id, c]));
  return input.draw.races.flatMap((r) =>
    r.clubs.map((id) => ({
      week_monday: input.monday,
      club_id: id,
      race_id: r.id,
      league: cleanLeague(by.get(id)?.league),
      roster: [...new Set(input.rosterOf(id))].sort(),
      aura: by.get(id)?.aura ?? null,
      minutes: null,
      players: null,
      place: null,
      move: null,
      decided_at: null,
    }))
  );
}

// ---- Places and moves -----------------------------------------------------------

// Places from time per player: most first, equal to the minute share a
// place (1, 1, 3).
export function placesOf(scores: { id: string; per: number }[]): Map<string, number> {
  const sorted = [...scores].sort((a, b) => b.per - a.per || a.id.localeCompare(b.id));
  const out = new Map<string, number>();
  sorted.forEach((s, i) => out.set(s.id, i > 0 && s.per === sorted[i - 1].per ? out.get(sorted[i - 1].id)! : i + 1));
  return out;
}

// What a place does to a club's league, in a race of `size` clubs.
export function moveOf(input: { place: number; lastPlace: number; size: number; per: number; league: number }): Move {
  const up = input.size >= RACE_SIZE ? UP_PLACES_FULL : UP_PLACES_SMALL;
  if (input.per > 0 && input.place <= up) return cleanLeague(input.league) >= LEAGUE_MAX ? 0 : 1;
  if (input.lastPlace > 1 && input.place === input.lastPlace) return cleanLeague(input.league) <= LEAGUE_MIN ? 0 : -1;
  return 0;
}

export type RaceStanding = { club_id: string; minutes: number; players: number; per: number; place: number; move: Move };

// The standing of one race: from what is stored for a decided entry, from
// the logs for one still open.
export function standingOf(entries: RaceEntry[], logs: MatchupLog[]): RaceStanding[] {
  const scored = entries.map((e) => {
    const players = e.players ?? e.roster.length;
    const minutes = e.minutes ?? sideMinutes(e, logs);
    return { e, players, minutes, per: perPlayerMinutes(minutes, players) };
  });
  const places = placesOf(scored.map((s) => ({ id: s.e.club_id, per: s.per })));
  const lastPlace = Math.max(0, ...places.values());
  return scored
    .map((s) => {
      const place = s.e.place ?? places.get(s.e.club_id)!;
      const move = s.e.move ?? moveOf({ place, lastPlace, size: entries.length, per: s.per, league: s.e.league });
      return { club_id: s.e.club_id, minutes: s.minutes, players: s.players, per: s.per, place, move };
    })
    .sort((a, b) => a.place - b.place || a.club_id.localeCompare(b.club_id));
}

// The result of a race, for the entries not decided yet. A decided entry is
// never touched.
export function decideRace(entries: RaceEntry[], logs: MatchupLog[]): (RaceStanding & { league_after: number })[] {
  const open = new Set(entries.filter((e) => !e.decided_at).map((e) => e.club_id));
  const league = new Map(entries.map((e) => [e.club_id, e.league]));
  return standingOf(entries, logs)
    .filter((s) => open.has(s.club_id))
    .map((s) => ({ ...s, league_after: cleanLeague((league.get(s.club_id) ?? START_LEAGUE) + s.move) }));
}

// ---- Weeks ---------------------------------------------------------------------

export function raceWeekIsOver(weekMonday: string, today: string): boolean {
  return shiftDay(weekMonday, 6) < today;
}

// ---- The winners (champs of the week) ------------------------------------------

// 1st place of a decided race with training, alone in 1st, with the club in
// 2nd and the gap to it. A race of ties for first has no winner.
export type RaceChamps = { clubId: string; otherId: string; roster: string[]; gap: number };
export function raceChampsOf(entries: RaceEntry[]): RaceChamps[] {
  const races = new Map<string, RaceEntry[]>();
  for (const e of entries) races.set(e.race_id, [...(races.get(e.race_id) ?? []), e]);
  const out: RaceChamps[] = [];
  for (const race of races.values()) {
    if (race.some((e) => !e.decided_at || e.place == null)) continue;
    const per = (e: RaceEntry) => perPlayerMinutes(e.minutes ?? 0, e.players ?? e.roster.length);
    const firsts = race.filter((e) => e.place === 1);
    if (firsts.length !== 1) continue;
    const win = firsts[0];
    const second = race.filter((e) => e !== win).sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || per(b) - per(a))[0];
    if (!second) continue;
    const gap = per(win) - per(second);
    if (per(win) > 0 && gap > 0) out.push({ clubId: win.club_id, otherId: second.club_id, roster: win.roster, gap });
  }
  return out;
}

// ---- What a screen shows ---------------------------------------------------------

export type RaceRow = {
  id: string;
  name: string;
  you: boolean;
  place: number;
  minutes: number; // time per player
  time: string;
  league: number;
  // up: in the places that move up; down: in last place (drops)
  zone: "up" | "down" | null;
};

export type RaceView = {
  state: "on" | "over" | "none";
  league: number; // the club's league now
  leagueName: string;
  rows: RaceRow[];
  upLine: string | null;
  downLine: string | null;
  line: string;
  last: string | null; // last week's result, said under this week's race
  cardLine: string | null;
  champs: boolean;
  recordLine: string;
  you: { place: number; time: string } | null;
};

export function raceView(input: {
  club: { id: string; name: string; members: number; league: number };
  today: string;
  monday: string; // this week's Monday (New York)
  // this club's entries, any weeks
  mine: RaceEntry[];
  // every entry of this week's and last week's races this club is in
  races: RaceEntry[];
  nameOf: (clubId: string) => string;
  logs: MatchupLog[];
}): RaceView {
  const league = cleanLeague(input.club.league);
  const last = shiftDay(input.monday, -7);
  const mineOf = (week: string) => input.mine.find((e) => e.week_monday === week) ?? null;
  const now = mineOf(input.monday);
  const before = mineOf(last);
  const won = input.mine.filter((e) => e.decided_at && e.place === 1 && (e.minutes ?? 0) > 0).length;
  const recordLine = raceRecordLine(won);
  const champs = Boolean(before?.decided_at && raceChampsOf(input.races.filter((e) => e.race_id === before.race_id)).some((c) => c.clubId === input.club.id));
  const lastLine =
    before?.decided_at && before.place != null
      ? raceResultLine({ place: before.place, move: (before.move ?? 0) as Move, leagueAfter: cleanLeague(before.league + (before.move ?? 0)) })
      : null;

  const board = (entry: RaceEntry, decided: boolean) => {
    const entries = input.races.filter((e) => e.race_id === entry.race_id);
    const standing = standingOf(entries, input.logs);
    const lastPlace = Math.max(...standing.map((s) => s.place));
    const leagueOf = new Map(entries.map((e) => [e.club_id, e.league]));
    const rows: RaceRow[] = standing.map((s) => {
      const move = decided ? s.move : moveOf({ place: s.place, lastPlace, size: entries.length, per: s.per, league: leagueOf.get(s.club_id) ?? league });
      return {
        id: s.club_id,
        name: s.club_id === input.club.id ? input.club.name : input.nameOf(s.club_id),
        you: s.club_id === input.club.id,
        place: s.place,
        minutes: s.per,
        time: fmtDuration(s.per),
        league: leagueOf.get(s.club_id) ?? START_LEAGUE,
        zone: move > 0 ? "up" : move < 0 ? "down" : null,
      };
    });
    const raceLeague = entry.league;
    return {
      rows,
      upLine: raceUpLine({ league: raceLeague, places: entries.length >= RACE_SIZE ? UP_PLACES_FULL : UP_PLACES_SMALL }),
      downLine: raceDownLine(raceLeague),
      entries,
    };
  };

  if (now) {
    const b = board(now, Boolean(now.decided_at));
    const me = b.rows.find((r) => r.you)!;
    // Nobody in the race has trained yet: every crew would read "1" with
    // "0m" and arrows. Send no board, just who the crew races.
    if (!now.decided_at && !b.rows.some((r) => r.minutes > 0)) {
      return {
        state: "on",
        league,
        leagueName: leagueName(league),
        rows: [],
        upLine: null,
        downLine: null,
        line: raceNotStartedLine(input.club.name, b.rows.filter((r) => !r.you).map((r) => r.name)),
        last: lastLine,
        cardLine: raceCardLine(now.league, b.rows.length),
        champs,
        recordLine,
        you: null,
      };
    }
    const i = b.rows.indexOf(me);
    const ahead = i > 0 ? b.rows[i - 1] : null;
    const tiedFirst = me.place === 1 ? b.rows.find((r) => !r.you && r.place === 1) ?? null : null;
    const next = b.rows[i + 1] ?? null;
    const line = raceStandingLine({
      club: input.club.name,
      place: me.place,
      gap: me.place === 1 ? (tiedFirst ? 0 : next ? me.minutes - next.minutes : 0) : (ahead ? ahead.minutes - me.minutes : 0),
      ahead: me.place === 1 ? tiedFirst?.name ?? null : ahead?.name ?? null,
      next: next && !tiedFirst ? next.name : null,
      started: b.rows.some((r) => r.minutes > 0),
      seed: `${input.club.id}:${input.today}`,
    });
    return {
      state: "on",
      league,
      leagueName: leagueName(league),
      rows: b.rows,
      upLine: b.upLine,
      downLine: b.downLine,
      line,
      last: lastLine,
      cardLine: raceCardLine(now.league, b.rows.length),
      champs,
      recordLine,
      you: { place: me.place, time: me.time },
    };
  }
  if (before?.decided_at) {
    const b = board(before, true);
    const me = b.rows.find((r) => r.you)!;
    return {
      state: "over",
      league,
      leagueName: leagueName(league),
      rows: b.rows,
      upLine: b.upLine,
      downLine: b.downLine,
      line: lastLine!,
      last: null,
      cardLine: null,
      champs,
      recordLine,
      you: { place: me.place, time: me.time },
    };
  }
  const line = input.club.members < RACE_MIN_PLAYERS ? raceSmallLine(RACE_MIN_PLAYERS) : before ? RACE_NONE_LINE : RACE_SOON_LINE;
  return {
    state: "none",
    league,
    leagueName: leagueName(league),
    rows: [],
    upLine: null,
    downLine: null,
    line,
    last: lastLine,
    cardLine: null,
    champs,
    recordLine,
    you: null,
  };
}

// The race as the one-on-one matchup's shape, for builds that only know the
// matchup card (27 and before): this club against the club one place in
// front of it (or, in first, the club one place back). The words are the
// race's own; the record line stays the old matchup record.
export function matchupFromRace(race: RaceView, oldRecordLine: string): MatchupView {
  const me = race.rows.find((r) => r.you) ?? null;
  const i = me ? race.rows.indexOf(me) : -1;
  const other = me ? (i > 0 ? race.rows[i - 1] : race.rows[i + 1]) ?? null : null;
  const side = (r: RaceRow) => ({ id: r.id, name: r.name, minutes: r.minutes, time: r.time });
  return {
    state: race.state,
    mine: me && other ? side(me) : null,
    theirs: me && other ? side(other) : null,
    line: race.line,
    last: race.last,
    cardLine: race.cardLine,
    recordLine: oldRecordLine,
    champs: race.champs,
  };
}

// ---- Top clubs ---------------------------------------------------------------------

export type TopClubFacts = {
  id: string;
  name: string;
  league: number;
  aura: number | null;
  players: number;
  minutes: number; // training this week by its players (gym and typed time never count)
  state: string | null;
};
export type TopClubRow = {
  id: string;
  name: string;
  place: number;
  league: number;
  leagueName: string;
  aura: number; // whole level
  players: number;
  minutes: number; // per player
  time: string;
  you: boolean; // the viewer is in this club
};

// Ranked by league (highest first), then this week's time per player, then
// name. Only clubs with RACE_MIN_PLAYERS players. `state` null: worldwide.
export function topClubs(input: { clubs: TopClubFacts[]; state: string | null; mine: ReadonlySet<string>; max?: number }): TopClubRow[] {
  const rows = input.clubs
    .filter((c) => c.players >= RACE_MIN_PLAYERS && (!input.state || c.state === input.state))
    .map((c) => ({ c, per: perPlayerMinutes(c.minutes, c.players), league: cleanLeague(c.league) }))
    .sort((a, b) => b.league - a.league || b.per - a.per || a.c.name.localeCompare(b.c.name) || a.c.id.localeCompare(b.c.id))
    .slice(0, input.max ?? TOP_CLUBS_MAX);
  return rows.map((r, i) => ({
    id: r.c.id,
    name: r.c.name,
    place: i + 1,
    league: r.league,
    leagueName: leagueName(r.league),
    aura: clubAuraLevel(r.c.aura),
    players: r.c.players,
    minutes: r.per,
    time: fmtDuration(r.per),
    you: input.mine.has(r.c.id),
  }));
}

// The two Top 10 boards one viewer is sent (GET /api/app/free/clubs/top).
export type TopClubsBoards = {
  available: boolean; // false until 114 is applied
  state: string | null; // the viewer's own state, from their zip; null without one
  worldwide: TopClubRow[];
  local: TopClubRow[] | null; // null: the viewer has no zip
};
