// The weekly club race (114): reading it for a club's card and page, the
// top clubs boards, and what the hourly run does (decide the races that
// have ended, draw this week's on Monday). The rules are pure in
// club-race.ts; the scoring is the matchup's own (club-matchups-server.ts
// trainingOf, club-matchups.ts sideMinutes).
//
// UNTIL MIGRATION 114 IS APPLIED the race tables are not there: every read
// here answers "not ready" and the callers keep the one-on-one matchup
// (083) exactly as before. Nothing fails.
//
// What a club's members are shown of another club: its name, its crest, its
// league, its club aura and its training time per player. Never a player,
// never a list, never its logo (a club's logo is for its own members, 094).
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { nyToday, shiftDay } from "./time";
import { startCronRun, updateCronRun } from "./cron-log";
import { auraLevel, auraPoints, onBoards, weekOf, type AuraLog, type Kind } from "./tracker";
import { clubIdsOf, type Admin } from "./tracker-server";
import type { Proof } from "./training-clock";
import { zipPlace } from "./zip-place";
import { MATCHUP_MIN_PLAYERS, matchupMonday, type MatchupView } from "./club-matchups";
import { matchableClubs, matchupFor, runClubMatchups, trainingOf, type MatchupRun } from "./club-matchups-server";
import {
  RACE_MIN_PLAYERS,
  START_LEAGUE,
  clubAura,
  clubPoint,
  clubState,
  cleanLeague,
  decideRace,
  drawRaces,
  entryRows,
  matchupFromRace,
  raceChampsOf,
  raceView,
  topClubs,
  type DrawClub,
  type RaceChamps,
  type RaceEntry,
  type RaceView,
  type TopClubFacts,
  type TopClubRow,
  type TopClubsBoards,
} from "./club-race";

const RACES = "elite_club_races";
const ENTRIES = "elite_club_race_entries";
const ENTRY_COLUMNS = "week_monday, club_id, race_id, league, roster, aura, minutes, players, place, move, decided_at";
export const CLUB_RACE_JOB = "club-race";

type Raw = Omit<RaceEntry, "roster" | "aura"> & { roster: string[] | null; aura: number | string | null };
const clean = (r: Raw): RaceEntry => ({
  ...r,
  roster: r.roster ?? [],
  aura: r.aura == null ? null : Number(r.aura),
  league: cleanLeague(r.league),
});

// ---- Is 114 there? -------------------------------------------------------------

let readyCache: { at: number; ready: boolean } | null = null;
const READY_TTL_MS = 60_000;

export async function raceTablesReady(admin: Admin): Promise<boolean> {
  if (readyCache && Date.now() - readyCache.at < READY_TTL_MS) return readyCache.ready;
  const [entries, league] = await Promise.all([
    admin.from(ENTRIES).select("club_id", { head: true, count: "exact" }).limit(1),
    admin.from("elite_tracker_clubs").select("league").limit(1),
  ]);
  const ready = !entries.error && !league.error;
  readyCache = { at: Date.now(), ready };
  return ready;
}

// ---- Aura and place, for a set of players -------------------------------------------

type AuraRow = {
  profile_id: string;
  trained_on: string;
  minutes: number;
  kind: Kind;
  photo_path: string | null;
  removed_at: string | null;
  week_target: number | null;
  created_at: string;
};

// Every player's aura level, the way their own profile works it out
// (tracker.ts auraPoints over all their logs).
export async function auraLevelsOf(admin: Admin, ids: string[]): Promise<Map<string, number>> {
  const unique = [...new Set(ids)];
  const logs = new Map<string, AuraLog[]>();
  const targets = new Map<string, number>();
  for (let i = 0; i < unique.length; i += 200) {
    const some = unique.slice(i, i + 200);
    const rows = await everyRow<AuraRow>((from, to) =>
      admin
        .from("elite_training_logs")
        .select("profile_id, trained_on, minutes, kind, photo_path, removed_at, week_target, created_at")
        .in("profile_id", some)
        .order("id")
        .range(from, to)
    );
    for (const l of rows) {
      logs.set(l.profile_id, [
        ...(logs.get(l.profile_id) ?? []),
        { trained_on: l.trained_on, minutes: l.minutes, kind: l.kind, photo: Boolean(l.photo_path) && !l.removed_at, week_target: l.week_target, at: l.created_at },
      ]);
    }
    const { data } = await admin.from("elite_trackers").select("profile_id, target_minutes").in("profile_id", some);
    for (const t of (data as { profile_id: string; target_minutes: number | null }[] | null) ?? []) targets.set(t.profile_id, t.target_minutes ?? 0);
  }
  return new Map(unique.map((id) => [id, auraLevel(auraPoints(logs.get(id) ?? [], targets.get(id) ?? 0)).level]));
}

type Where = { lat: number; lng: number; state: string };
// Where each player is, from their own zip (111). Nobody without one; an
// empty map before 111.
export async function placesOfPlayers(admin: Admin, ids: string[]): Promise<Map<string, Where>> {
  const out = new Map<string, Where>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data, error } = await admin.from("elite_profiles").select("id, zip").in("id", unique.slice(i, i + 200));
    if (error) return out;
    for (const r of (data as { id: string; zip: string | null }[] | null) ?? []) {
      const at = zipPlace(r.zip);
      if (at) out.set(r.id, { lat: at.lat, lng: at.lng, state: at.state });
    }
  }
  return out;
}

async function leaguesOf(admin: Admin, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await admin.from("elite_tracker_clubs").select("id, league").in("id", unique.slice(i, i + 200));
    for (const c of (data as { id: string; league: number | null }[] | null) ?? []) out.set(c.id, cleanLeague(c.league ?? START_LEAGUE));
  }
  return out;
}

// ---- A club's race -----------------------------------------------------------------

// A club's race for its card and its page: this week's, or last week's as it
// ended. null when 114 is not applied.
export async function raceFor(
  admin: Admin,
  club: { id: string; name: string; members: number },
  today: string
): Promise<RaceView | null> {
  if (!(await raceTablesReady(admin))) return null;
  const monday = matchupMonday(today);
  const last = shiftDay(monday, -7);
  const [mineRes, league] = await Promise.all([
    admin.from(ENTRIES).select(ENTRY_COLUMNS).eq("club_id", club.id).order("week_monday", { ascending: false }).limit(600),
    leaguesOf(admin, [club.id]),
  ]);
  if (mineRes.error) return null;
  const mine = ((mineRes.data as Raw[] | null) ?? []).map(clean);
  const raceIds = [...new Set(mine.filter((e) => e.week_monday >= last).map((e) => e.race_id))];
  let races: RaceEntry[] = [];
  if (raceIds.length) {
    const { data } = await admin.from(ENTRIES).select(ENTRY_COLUMNS).in("race_id", raceIds);
    races = ((data as Raw[] | null) ?? []).map(clean);
  }
  const otherIds = [...new Set(races.map((e) => e.club_id).filter((id) => id !== club.id))];
  const names = new Map<string, string>();
  if (otherIds.length) {
    const { data } = await admin.from("elite_tracker_clubs").select("id, name").in("id", otherIds);
    for (const c of (data as { id: string; name: string }[] | null) ?? []) names.set(c.id, c.name);
  }
  const open = races.filter((e) => !e.decided_at);
  const logs = open.length ? await trainingOf(admin, open.flatMap((e) => e.roster), last, shiftDay(monday, 6)) : [];
  return raceView({
    club: { ...club, league: league.get(club.id) ?? START_LEAGUE },
    today,
    monday,
    mine,
    races,
    nameOf: (id) => names.get(id) ?? "A club",
    logs,
  });
}

// A club's club aura: the average of its players' aura levels.
export async function clubAuraFor(admin: Admin, memberIds: string[]): Promise<number | null> {
  if (memberIds.length === 0) return null;
  const levels = await auraLevelsOf(admin, memberIds);
  return clubAura([...levels.values()]);
}

// What a club's card and page carry about the week's competition: the race
// (114), and the same as a matchup for the builds that only draw the
// matchup card; before 114, the one-on-one matchup as it always was.
export type ClubCompetition = { race: RaceView | null; matchup: MatchupView | null; league: number | null };
export async function clubCompetitionFor(
  admin: Admin,
  club: { id: string; name: string; members: number },
  today: string
): Promise<ClubCompetition> {
  const [race, old] = await Promise.all([raceFor(admin, club, today), matchupFor(admin, club, today)]);
  if (!race) return { race: null, matchup: old, league: null };
  // a week already matched one-on-one before 114 went in keeps its matchup
  // until the first race is drawn
  if (race.state === "none" && old && old.state !== "none") return { race, matchup: old, league: race.league };
  return { race, matchup: matchupFromRace(race, old?.recordLine ?? "Weeks won: 0. Weeks lost: 0. Draws: 0."), league: race.league };
}

// The same, for a page that has only the viewer (the website's club page).
// The example account and a build with no database have none.
export async function clubCompetitionForViewer(
  viewer: { demo?: boolean },
  club: { id: string; name: string; members: number; ended: boolean },
  today: string
): Promise<ClubCompetition> {
  if (viewer.demo || club.ended) return { race: null, matchup: null, league: null };
  const admin = createServiceClient();
  return admin ? clubCompetitionFor(admin, club, today) : { race: null, matchup: null, league: null };
}

// ---- Top clubs -------------------------------------------------------------------------

type TopFacts = { clubs: TopClubFacts[]; at: number };
let topCache: TopFacts | null = null;
const TOP_TTL_MS = 5 * 60_000;

type ClubRow = { id: string; name: string; league: number | null };
type Member = { club_id: string; profile_id: string };
type LogRow = { profile_id: string; trained_on: string; minutes: number; kind: Kind; proof: Proof | null };

// Every live club's facts for the boards: league, players, this week's
// training, club aura and state. Kept five minutes.
async function topFacts(admin: Admin, today: string): Promise<TopClubFacts[]> {
  if (topCache && Date.now() - topCache.at < TOP_TTL_MS) return topCache.clubs;
  const clubs = await everyRow<ClubRow>((from, to) =>
    admin.from("elite_tracker_clubs").select("id, name, league").is("archived_at", null).order("id").range(from, to)
  );
  const members = await everyRow<Member>((from, to) =>
    admin.from("elite_tracker_club_members").select("club_id, profile_id").order("club_id").order("profile_id").range(from, to)
  );
  const roster = new Map<string, string[]>();
  for (const m of members) roster.set(m.club_id, [...(roster.get(m.club_id) ?? []), m.profile_id]);
  const live = clubs.filter((c) => (roster.get(c.id)?.length ?? 0) >= RACE_MIN_PLAYERS);
  const players = [...new Set(live.flatMap((c) => roster.get(c.id) ?? []))];
  const monday = weekOf(today).monday;
  const week: LogRow[] = [];
  for (let i = 0; i < players.length; i += 200) {
    week.push(
      ...(await everyRow<LogRow>((from, to) =>
        admin
          .from("elite_training_logs")
          .select("profile_id, trained_on, minutes, kind, proof")
          .in("profile_id", players.slice(i, i + 200))
          .gte("trained_on", monday)
          .lte("trained_on", today)
          .order("id")
          .range(from, to)
      ))
    );
  }
  const minutesBy = new Map<string, number>();
  for (const l of week) if (onBoards(l)) minutesBy.set(l.profile_id, (minutesBy.get(l.profile_id) ?? 0) + l.minutes);
  const [auras, places] = await Promise.all([auraLevelsOf(admin, players), placesOfPlayers(admin, players)]);
  const facts = live.map((c) => {
    const ids = roster.get(c.id) ?? [];
    return {
      id: c.id,
      name: c.name,
      league: cleanLeague(c.league ?? START_LEAGUE),
      players: ids.length,
      minutes: ids.reduce((s, id) => s + (minutesBy.get(id) ?? 0), 0),
      aura: clubAura(ids.map((id) => auras.get(id) ?? 0)),
      state: clubState(ids.map((id) => places.get(id)?.state)),
    };
  });
  topCache = { clubs: facts, at: Date.now() };
  return facts;
}


// The two Top 10 boards for one viewer: worldwide, and the viewer's state.
export async function topClubsFor(viewerId: string, today: string = nyToday()): Promise<TopClubsBoards> {
  const admin = createServiceClient();
  if (!admin || !(await raceTablesReady(admin))) return { available: false, state: null, worldwide: [], local: null };
  const [facts, me, ids] = await Promise.all([topFacts(admin, today), placesOfPlayers(admin, [viewerId]), clubIdsOf(admin, viewerId)]);
  const mine = new Set(ids);
  const state = me.get(viewerId)?.state ?? null;
  return {
    available: true,
    state,
    worldwide: topClubs({ clubs: facts, state: null, mine }),
    local: state ? topClubs({ clubs: facts, state, mine }) : null,
  };
}

// ---- The winners of a week (champs of the week) ------------------------------------

export async function raceChampsForWeek(admin: Admin, weekMonday: string): Promise<RaceChamps[]> {
  if (!(await raceTablesReady(admin))) return [];
  const rows = await everyRow<Raw>((from, to) =>
    admin.from(ENTRIES).select(ENTRY_COLUMNS).eq("week_monday", weekMonday).order("club_id").range(from, to)
  );
  return raceChampsOf(rows.map(clean));
}

// ---- The hourly run -----------------------------------------------------------------

export type RaceRun = { status: "off" | "idle" | "done" | "failed"; races: number; alone: number; decided: number; matchups?: MatchupRun };
const NOTHING: RaceRun = { status: "idle", races: 0, alone: 0, decided: 0 };
const DECIDE_BUDGET_MS = 60_000;

// The draw for this week: every club that can race and is in no race yet.
async function toDraw(admin: Admin, monday: string): Promise<{ races: { id: string; week_monday: string; group_key: string; league: number }[]; entries: RaceEntry[]; alone: number }> {
  const [clubs, members, drawn] = await Promise.all([
    matchableClubs(admin),
    everyRow<Member>((from, to) =>
      admin.from("elite_tracker_club_members").select("club_id, profile_id").order("club_id").order("profile_id").range(from, to)
    ),
    everyRow<{ club_id: string }>((from, to) => admin.from(ENTRIES).select("club_id").eq("week_monday", monday).order("club_id").range(from, to)),
  ]);
  const roster = new Map<string, string[]>();
  for (const m of members) roster.set(m.club_id, [...(roster.get(m.club_id) ?? []), m.profile_id]);
  const has = new Set(drawn.map((r) => r.club_id));
  const ready = clubs.filter((c) => !has.has(c.id) && (roster.get(c.id)?.length ?? 0) >= MATCHUP_MIN_PLAYERS);
  if (ready.length === 0) return { races: [], entries: [], alone: 0 };
  const players = ready.flatMap((c) => roster.get(c.id) ?? []);
  const [leagues, auras, places] = await Promise.all([
    leaguesOf(admin, ready.map((c) => c.id)),
    auraLevelsOf(admin, players),
    placesOfPlayers(admin, players),
  ]);
  const drawClubs: DrawClub[] = ready.map((c) => {
    const ids = roster.get(c.id) ?? [];
    return {
      id: c.id,
      group: c.group,
      league: leagues.get(c.id) ?? START_LEAGUE,
      aura: clubAura(ids.map((id) => auras.get(id) ?? 0)),
      at: clubPoint(ids.map((id) => places.get(id) ?? null)),
    };
  });
  const draw = drawRaces({ clubs: drawClubs, monday });
  return {
    races: draw.races.map((r) => ({ id: r.id, week_monday: monday, group_key: r.group, league: r.league })),
    entries: entryRows({ draw, monday, clubs: drawClubs, rosterOf: (id) => roster.get(id) ?? [] }),
    alone: draw.alone.length,
  };
}

// Decide the races of weeks that have ended. Each entry is written once;
// a club's league moves only in the same run that decided its entry, and
// is set from the league it raced in, so a second run changes nothing.
async function decideOpen(admin: Admin, monday: string): Promise<number> {
  const open = (
    await everyRow<Raw>((from, to) =>
      admin.from(ENTRIES).select(ENTRY_COLUMNS).is("decided_at", null).lt("week_monday", monday).order("week_monday").order("club_id").range(from, to)
    )
  ).map(clean);
  const raceIds = [...new Set(open.map((e) => e.race_id))];
  const started = Date.now();
  let decided = 0;
  for (const raceId of raceIds) {
    if (Date.now() - started > DECIDE_BUDGET_MS) break;
    const { data } = await admin.from(ENTRIES).select(ENTRY_COLUMNS).eq("race_id", raceId);
    const entries = ((data as Raw[] | null) ?? []).map(clean);
    if (entries.length === 0) continue;
    const week = entries[0].week_monday;
    const logs = await trainingOf(admin, entries.flatMap((e) => e.roster), week, shiftDay(week, 6));
    const at = new Date().toISOString();
    for (const d of decideRace(entries, logs)) {
      const { data: done } = await admin
        .from(ENTRIES)
        .update({ minutes: d.minutes, players: d.players, place: d.place, move: d.move, decided_at: at })
        .eq("week_monday", week)
        .eq("club_id", d.club_id)
        .is("decided_at", null)
        .select("club_id");
      if ((done as unknown[] | null)?.length && d.move !== 0) {
        await admin.from("elite_tracker_clubs").update({ league: d.league_after }).eq("id", d.club_id);
      }
    }
    decided++;
  }
  return decided;
}

// One hourly run. Before 114: the one-on-one matchup exactly as before.
// After: the matchups already made are still decided (none is made), then
// the races that ended are decided and this week's are drawn (on Monday,
// or any day the week has no race yet). Never throws.
export async function runClubRaces(opts: { authed: boolean; today?: string }): Promise<RaceRun> {
  const admin = createServiceClient();
  if (!admin) return { ...NOTHING, status: "off" };
  if (!(await raceTablesReady(admin))) {
    const matchups = await runClubMatchups(opts);
    return { ...NOTHING, status: matchups.status, matchups };
  }
  const today = opts.today ?? nyToday();
  const monday = matchupMonday(today);
  const matchups = await runClubMatchups({ ...opts, matchNew: false }).catch(() => undefined);
  let runId: string | null = null;
  try {
    const [thisWeek, waiting] = await Promise.all([
      admin.from(ENTRIES).select("club_id", { count: "exact", head: true }).eq("week_monday", monday),
      admin.from(ENTRIES).select("club_id", { count: "exact", head: true }).is("decided_at", null).lt("week_monday", monday),
    ]);
    if (thisWeek.error) return { ...NOTHING, status: "off", matchups };
    const drawDue = today === monday || (thisWeek.count ?? 0) === 0;
    // last week is decided (and leagues moved) BEFORE this week is drawn,
    // so the draw reads the leagues the clubs have now
    const decided = (waiting.count ?? 0) > 0 ? await decideOpen(admin, monday) : 0;
    const draw = drawDue ? await toDraw(admin, monday) : { races: [], entries: [], alone: 0 };
    if (draw.entries.length === 0 && decided === 0) return { ...NOTHING, matchups };

    runId = await startCronRun({ job: CLUB_RACE_JOB, trigger: "cron", authed: opts.authed });
    let failed: string | null = null;
    if (draw.races.length) {
      const races = await admin.from(RACES).upsert(draw.races, { onConflict: "id", ignoreDuplicates: true });
      if (races.error) failed = races.error.message;
      for (let i = 0; i < draw.entries.length && !failed; i += 500) {
        const { error } = await admin
          .from(ENTRIES)
          .upsert(draw.entries.slice(i, i + 500), { onConflict: "week_monday,club_id", ignoreDuplicates: true });
        if (error) failed = error.message;
      }
    }
    const parts = [
      draw.races.length ? `${draw.races.length} races drawn` : null,
      draw.alone ? `${draw.alone} clubs with no race` : null,
      decided ? `${decided} races decided` : null,
    ].filter(Boolean);
    await updateCronRun(runId, {
      built: draw.races.length,
      skipped: draw.alone,
      errors: failed ? [{ name: "club race", error: failed }] : [],
      summary: failed ? "could not store this week's races" : parts.join(", ") || "nothing to do",
      finished: true,
    });
    return { status: failed ? "failed" : "done", races: failed ? 0 : draw.races.length, alone: draw.alone, decided, matchups };
  } catch (e) {
    const error = e instanceof Error ? e.message : "unknown error";
    await updateCronRun(runId, { errors: [{ name: "club race", error }], summary: "failed", finished: true }).catch(() => undefined);
    return { ...NOTHING, status: "failed", matchups };
  }
}
