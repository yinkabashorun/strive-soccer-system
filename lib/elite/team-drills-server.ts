// TEAM DRILLS, read and written with the service client (lib/elite/
// team-drills.ts has the rules and every word).
//
// FAIL CLOSED. Until migration 117 is applied the two tables are not
// there: then no coach is offered team drills (the coach screen says they
// are not switched on), no player is sent a "From Coach" card, and nothing
// else changes. Any read that fails counts the same way: an error never
// shows a card or counts a drill.
//
// Every read and write is for the signed-in viewer, whose id comes from
// the session, never from the phone.
import { createHash } from "node:crypto";
import { createServiceClient } from "./supabase/server";
import type { Viewer } from "./session";
import { avatarsOf, clubById, clubIdsOf, fullNamesOf, membersOf } from "./tracker-server";
import { teamInfoOf, orgById } from "./official-teams-db";
import { clubsCoachedBy } from "./club-coaches-server";
import { getDrillBank, filmedBankOnly } from "./data";
import { loadKidDrillBank } from "./app-data";
import { drillPoster } from "./drill-poster";
import { stripLabel } from "./courses";
import { absoluteMedia } from "./app-payload";
import { APP_URL } from "./app-url";
import { nyToday } from "./time";
import { noticeFriendPassed } from "./free-notices-server";
import { crewLiveAfterTraining } from "./crew-chat-server";
import { shortName } from "./tracker";
import type { Drill } from "./types";
import type { AppDrillBank } from "./app-contract";
import {
  TEAM_DRILLS_MAX,
  TEAM_DRILLS_WORDS,
  allDrillsLine,
  cleanDrillPick,
  doneLine,
  doneSeconds,
  planTeamDrills,
  teamDrillsHeader,
  teamDrillsLogMinutes,
  teamDrillsWeek,
  type AppTeamDrill,
  type AppTeamDrills,
  type AppTeamDrillsCoach,
  type TeamDrillRow,
} from "./team-drills";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

const DRILLS = "elite_team_drills";
const DONE = "elite_team_drill_done";
const OFFLINE = "That didn't go through. Try again.";

// Postgres "relation does not exist" (42P01) and PostgREST's schema cache
// misses (PGRST205, PGRST200, PGRST204).
export function missingTeamDrills(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "42703", "PGRST205", "PGRST200", "PGRST204"].includes(error.code ?? "") || /elite_team_drill/i.test(error.message ?? "");
}

type Row = TeamDrillRow & { team_id: string; week_monday: string; assigned_by: string | null; created_at: string };
const ROW_COLUMNS = "id, team_id, week_monday, drill_id, sort, assigned_by, created_at, removed_at";

// This week's rows of one team (removed ones too: the plan needs them).
// null: 117 is not applied, or the read failed.
async function weekRows(admin: Admin, teamId: string, week: string): Promise<Row[] | null> {
  const { data, error } = await admin.from(DRILLS).select(ROW_COLUMNS).eq("team_id", teamId).eq("week_monday", week).order("sort");
  return error ? null : ((data as Row[] | null) ?? []);
}

// A live official team, or null (a crew, ended, missing, or 103 not applied).
async function liveTeam(admin: Admin, teamId: string): Promise<{ id: string; name: string; orgId: string } | null> {
  const info = await teamInfoOf(admin, [teamId]);
  const facts = info.byId.get(teamId);
  if (!facts) return null;
  const club = await clubById(admin, teamId);
  if (!club || club.archived_at) return null;
  return { id: club.id, name: club.name, orgId: facts.orgId };
}

// May this account pick the team's drills: one of its coaches (102), or
// the director of its club (103).
export async function mayAssign(admin: Admin, profileId: string, team: { id: string; orgId: string }): Promise<boolean> {
  const coached = await clubsCoachedBy(admin, profileId);
  if (coached.ids.includes(team.id)) return true;
  const org = await orgById(admin, team.orgId);
  return Boolean(org && !org.archived_at && org.director_profile_id === profileId);
}

// The drills behind some rows, as the phone shows them.
async function drillsById(ids: readonly string[]): Promise<Map<string, Drill>> {
  const out = new Map<string, Drill>();
  if (!ids.length) return out;
  const { drills } = await getDrillBank({ onlyWithVideo: true });
  for (const d of drills) if (ids.includes(d.id)) out.set(d.id, d);
  return out;
}

const media = (src: string | null | undefined) => absoluteMedia(src ?? null, APP_URL);

function appDrill(row: { id: string }, d: Drill, done: boolean): AppTeamDrill {
  return {
    id: row.id,
    drillId: d.id,
    title: stripLabel(d.title),
    minutes: d.minutes,
    reps: (d.reps ?? "").trim(),
    how: (d.how ?? "").trim(),
    cues: (d.cues ?? "").trim(),
    poster: media(drillPoster(d.video_url)),
    video: media(d.video_url || null),
    done,
  };
}

// The live rows of a week, each with its drill (a drill no longer filmed
// and active is left out: it can't be trained).
async function liveDrills(rows: readonly Row[]): Promise<{ row: Row; drill: Drill }[]> {
  const live = rows.filter((r) => !r.removed_at).sort((a, b) => a.sort - b.sort);
  const drills = await drillsById(live.map((r) => r.drill_id));
  return live.flatMap((row) => (drills.get(row.drill_id) ? [{ row, drill: drills.get(row.drill_id)! }] : []));
}

// ---- The player ---------------------------------------------------------------------------

// The team (one at most) this player is on, if any.
async function teamOfPlayer(admin: Admin, profileId: string): Promise<{ id: string; name: string; orgId: string } | null> {
  const ids = await clubIdsOf(admin, profileId);
  if (!ids.length) return null;
  const info = await teamInfoOf(admin, ids);
  for (const id of ids) {
    if (!info.byId.has(id)) continue;
    const t = await liveTeam(admin, id);
    if (t) return t;
  }
  return null;
}

// The "From Coach" card on Train, or null (no team, no drills this week,
// or 117 not applied).
export async function teamDrillsForPlayer(viewer: Viewer, today = nyToday()): Promise<AppTeamDrills | null> {
  if (viewer.demo || viewer.role !== "player") return null;
  const admin = createServiceClient();
  if (!admin) return null;
  const team = await teamOfPlayer(admin, viewer.profile.id);
  if (!team) return null;
  const rows = await weekRows(admin, team.id, teamDrillsWeek(today));
  if (!rows) return null;
  const live = await liveDrills(rows);
  if (!live.length) return null;
  const { data: doneRows, error } = await admin
    .from(DONE)
    .select("team_drill_id")
    .eq("profile_id", viewer.profile.id)
    .in(
      "team_drill_id",
      live.map((l) => l.row.id)
    );
  if (error) return null;
  const done = new Set(((doneRows as { team_drill_id: string }[] | null) ?? []).map((r) => r.team_drill_id));
  // who picked them: the latest picker this week
  const picker = [...live].sort((a, b) => b.row.created_at.localeCompare(a.row.created_at))[0]?.row.assigned_by ?? null;
  const names = picker ? await fullNamesOf(admin, [picker]) : new Map<string, string>();
  const drills = live.map((l) => appDrill(l.row, l.drill, done.has(l.row.id)));
  const doneCount = drills.filter((d) => d.done).length;
  return {
    teamId: team.id,
    teamName: team.name,
    header: teamDrillsHeader(names.get(picker ?? "") ?? ""),
    line: doneLine(doneCount, drills.length),
    doneCount,
    drills,
  };
}

// The stable id of the one entry a finished week of team drills puts on a
// player's week: the same player, team and week always give the same id.
export function teamDrillsLogId(profileId: string, teamId: string, week: string): string {
  const h = createHash("sha256").update(`strive-team-drills:${profileId}:${teamId}:${week}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export type DoneAnswer =
  | { ok: true; added: number | null; clockRunning: boolean; doneCount: number; total: number }
  | { ok: false; status: 400 | 403 | 404 | 503; error: string };

// A player taps Done on one of their team's drills. A second Done of the
// same drill changes nothing. When it finishes the week's drills, the real
// minutes go on the player's week once (never while a training clock is
// running: the clock counts that time).
export async function markTeamDrillDone(
  viewer: Viewer,
  input: { id: unknown; seconds: unknown; clock?: unknown },
  today = nyToday()
): Promise<DoneAnswer> {
  if (viewer.demo || viewer.role !== "player") return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.gone };
  const id = typeof input.id === "string" ? input.id.toLowerCase() : "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, status: 400, error: TEAM_DRILLS_WORDS.gone };
  const admin = createServiceClient();
  if (!admin) return { ok: false, status: 503, error: OFFLINE };
  const { data, error } = await admin.from(DRILLS).select(ROW_COLUMNS).eq("id", id).maybeSingle();
  if (error) return { ok: false, status: missingTeamDrills(error) ? 404 : 503, error: missingTeamDrills(error) ? TEAM_DRILLS_WORDS.notReady : OFFLINE };
  const row = data as Row | null;
  if (!row || row.removed_at) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.gone };
  // only a player on that team, and the team still a live official team
  const team = await liveTeam(admin, row.team_id);
  if (!team || !(await clubIdsOf(admin, viewer.profile.id)).includes(team.id)) return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.gone };
  const drill = (await drillsById([row.drill_id])).get(row.drill_id);
  if (!drill) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.gone };
  const seconds = doneSeconds(input.seconds, drill.minutes);
  const { error: insertError } = await admin
    .from(DONE)
    .upsert({ team_drill_id: row.id, profile_id: viewer.profile.id, actual_seconds: seconds }, { onConflict: "team_drill_id,profile_id", ignoreDuplicates: true });
  if (insertError) return { ok: false, status: 503, error: OFFLINE };
  // where the week of this row stands for the player
  const rows = await weekRows(admin, row.team_id, row.week_monday);
  const live = rows ? await liveDrills(rows) : [];
  const { data: doneRows } = await admin
    .from(DONE)
    .select("team_drill_id, actual_seconds")
    .eq("profile_id", viewer.profile.id)
    .in(
      "team_drill_id",
      live.map((l) => l.row.id)
    );
  const done = new Map(((doneRows as { team_drill_id: string; actual_seconds: number | null }[] | null) ?? []).map((r) => [r.team_drill_id, r.actual_seconds]));
  const clockRunning = input.clock === true || (await clockRunsFor(admin, viewer.profile.id));
  const minutes = teamDrillsLogMinutes(
    live.map((l) => ({ id: l.row.id, minutes: l.drill.minutes })),
    done
  );
  let added: number | null = null;
  if (minutes !== null && !clockRunning) added = await putOnWeek(admin, viewer.profile.id, row.team_id, row.week_monday, minutes, today);
  return { ok: true, added, clockRunning, doneCount: live.filter((l) => done.has(l.row.id)).length, total: live.length };
}

// Is a training clock running for this account (the server's own record of
// a clock started with a signal, 089)? An error is "no".
async function clockRunsFor(admin: Admin, profileId: string): Promise<boolean> {
  const { data, error } = await admin.from("elite_training_clocks").select("profile_id").eq("profile_id", profileId).maybeSingle();
  return !error && Boolean(data);
}

// The week's minutes on the player's week, once. A coach who adds a drill
// after the player finished, and the player finishes that one too, moves
// the same entry's minutes up; the entry is never written twice.
async function putOnWeek(admin: Admin, profileId: string, teamId: string, week: string, minutes: number, today: string): Promise<number | null> {
  try {
    const { data: tracker } = await admin.from("elite_trackers").select("profile_id, target_minutes").eq("profile_id", profileId).maybeSingle();
    if (!tracker) return null;
    const id = teamDrillsLogId(profileId, teamId, week);
    const { error } = await admin.from("elite_training_logs").insert({
      id,
      profile_id: profileId,
      trained_on: today,
      minutes,
      kind: "training",
      proof: "session", // timed drill by drill: it counts on every board
      week_target: (tracker as { target_minutes: number | null }).target_minutes || null,
    });
    if (!error) {
      await noticeFriendPassed({ posterId: profileId, entryId: id, today }).catch(() => []);
      await crewLiveAfterTraining({ posterId: profileId, entryId: id, today }).catch(() => 0);
      return minutes;
    }
    if (String(error.code ?? "") !== "23505") return null;
    // already on the week: only its minutes can move, and only up
    const { data: before } = await admin.from("elite_training_logs").select("minutes").eq("id", id).eq("profile_id", profileId).maybeSingle();
    const was = (before as { minutes: number } | null)?.minutes ?? minutes;
    if (minutes <= was) return null;
    const { error: upError } = await admin.from("elite_training_logs").update({ minutes }).eq("id", id).eq("profile_id", profileId);
    return upError ? null : minutes - was;
  } catch {
    return null;
  }
}

// ---- The coach --------------------------------------------------------------------------

export type CoachAnswer = { ok: true; view: AppTeamDrillsCoach } | { ok: false; status: 403 | 404 | 503; error: string };

// This week's drills of a team, with who finished them.
export async function teamDrillsForCoach(viewer: Viewer, teamId: string, today = nyToday()): Promise<CoachAnswer> {
  if (viewer.demo) return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.notCoach };
  const admin = createServiceClient();
  if (!admin) return { ok: false, status: 503, error: OFFLINE };
  const team = await liveTeam(admin, teamId);
  if (!team) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.gone };
  if (viewer.role === "player" && !(await mayAssign(admin, viewer.profile.id, team))) return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.notCoach };
  const week = teamDrillsWeek(today);
  const rows = await weekRows(admin, team.id, week);
  if (!rows) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.notReady };
  const live = await liveDrills(rows);
  const members = (await membersOf(admin, team.id)).map((m) => m.profile_id);
  const doneRows: { team_drill_id: string; profile_id: string }[] = [];
  if (live.length && members.length) {
    const { data } = await admin
      .from(DONE)
      .select("team_drill_id, profile_id")
      .in(
        "team_drill_id",
        live.map((l) => l.row.id)
      )
      .in("profile_id", members);
    doneRows.push(...(((data as typeof doneRows | null) ?? [])));
  }
  const [names, photos] = await Promise.all([fullNamesOf(admin, members), avatarsOf(admin, members)]);
  const total = live.length;
  const rowsOut = members
    .map((id) => {
      const done = doneRows.filter((d) => d.profile_id === id).length;
      return { id, name: shortName(names.get(id) ?? "") || "A player", photo: photos.get(id) ?? null, done, total, all: total > 0 && done >= total, line: total ? `${done} of ${total}` : "" };
    })
    .sort((a, b) => b.done - a.done || a.name.localeCompare(b.name));
  const allCount = rowsOut.filter((r) => r.all).length;
  return {
    ok: true,
    view: {
      teamId: team.id,
      teamName: team.name,
      week,
      line: total ? allDrillsLine(allCount, members.length) : TEAM_DRILLS_WORDS.coachNone,
      allCount,
      players: members.length,
      drills: live.map((l) => {
        const { done: _done, ...rest } = appDrill(l.row, l.drill, false);
        void _done;
        return { ...rest, finished: doneRows.filter((d) => d.team_drill_id === l.row.id).length };
      }),
      rows: rowsOut,
    },
  };
}

// The drills a coach may pick from: every filmed drill in the bank.
export async function teamDrillsBank(viewer: Viewer, teamId: string): Promise<AppDrillBank | null> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return null;
  const team = await liveTeam(admin, teamId);
  if (!team) return null;
  if (viewer.role === "player" && !(await mayAssign(admin, viewer.profile.id, team))) return null;
  return loadKidDrillBank();
}

export type SetAnswer = { ok: true; line: string } | { ok: false; status: 400 | 403 | 404 | 503; error: string };

// The coach saves this week's drills, in order. A drill taken off keeps
// who finished it; one picked again comes back with them.
export async function setTeamDrills(viewer: Viewer, teamId: string, rawIds: unknown, today = nyToday()): Promise<SetAnswer> {
  if (viewer.demo) return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.notCoach };
  const picked = cleanDrillPick(rawIds);
  if (!picked) return { ok: false, status: 400, error: Array.isArray(rawIds) && rawIds.length > TEAM_DRILLS_MAX ? TEAM_DRILLS_WORDS.tooMany : TEAM_DRILLS_WORDS.badPick };
  const admin = createServiceClient();
  if (!admin) return { ok: false, status: 503, error: OFFLINE };
  const team = await liveTeam(admin, teamId);
  if (!team) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.gone };
  if (viewer.role === "player" && !(await mayAssign(admin, viewer.profile.id, team))) return { ok: false, status: 403, error: TEAM_DRILLS_WORDS.notCoach };
  // every pick is a filmed, active drill in the bank
  const { drills } = await getDrillBank({ onlyWithVideo: true });
  const filmed = new Set(filmedBankOnly(drills, true).map((d) => d.id));
  if (picked.some((id) => !filmed.has(id))) return { ok: false, status: 400, error: TEAM_DRILLS_WORDS.badPick };
  const week = teamDrillsWeek(today);
  const rows = await weekRows(admin, team.id, week);
  if (!rows) return { ok: false, status: 404, error: TEAM_DRILLS_WORDS.notReady };
  const plan = planTeamDrills(rows, picked);
  const now = new Date().toISOString();
  if (plan.remove.length) {
    const { error } = await admin.from(DRILLS).update({ removed_at: now }).in("id", plan.remove);
    if (error) return { ok: false, status: 503, error: OFFLINE };
  }
  for (const k of plan.keep) {
    const { error } = await admin.from(DRILLS).update({ sort: k.sort, removed_at: null }).eq("id", k.id);
    if (error) return { ok: false, status: 503, error: OFFLINE };
  }
  if (plan.add.length) {
    const { error } = await admin
      .from(DRILLS)
      .insert(plan.add.map((a) => ({ team_id: team.id, week_monday: week, drill_id: a.drill_id, sort: a.sort, assigned_by: viewer.profile.id })));
    if (error) return { ok: false, status: 503, error: OFFLINE };
  }
  return { ok: true, line: picked.length ? TEAM_DRILLS_WORDS.saved : TEAM_DRILLS_WORDS.noneYet };
}

// For the coach view (102): this week's completion of a team, or null for
// a crew or before 117.
export async function teamDrillsCompletion(viewer: Viewer, clubId: string): Promise<AppTeamDrillsCoach | null> {
  const ans = await teamDrillsForCoach(viewer, clubId).catch(() => null);
  return ans && ans.ok && ans.view.drills.length ? ans.view : null;
}

export { liveTeam };
