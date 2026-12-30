// CLUB ORGANIZATIONS AND TEAMS on the server (lib/elite/official-teams.ts has
// the rules and the words; migration 103 the tables).
//
// FAIL CLOSED. Until 103 is applied every read answers "not available":
// the Clubs tab gets { available: false } and shows only crews, nothing can
// be started, and every write is refused with "Clubs are not switched on
// yet." No error ever makes anyone a director, a coach or a team member.
//
// Every write is for the signed-in viewer, whose id comes from the session.
// Only the service client writes (the tables have no write policy).
import { APP_URL } from "./app-url";
import { createServiceClient } from "./supabase/server";
import type { Viewer } from "./session";
import { fmtDuration } from "./time-trained";
import { notifyProfile } from "./notify";
import { teamMessageNotice } from "./notices";
import { textCoaches } from "./coach-alerts";
import { attachAffiliate, affiliateByCode } from "./affiliate-server";
import { addPromoter } from "./firstpromoter";
import { clubsCoachedBy, missingCoachTable } from "./club-coaches-server";
import {
  avatarsOf,
  clubById,
  clubIdsOf,
  entriesOf,
  fullNamesOf,
  joinClub,
  membersOf,
  namesOf,
  signPhotos,
  type Admin,
  type ClubRow,
  type ClubRequestResult,
} from "./tracker-server";
import { CLUB_REQUESTS_PENDING_MAX, POST_BUCKET, clubLink, initialsOf, looksLikeJpeg, newReferralCode, weekOf } from "./tracker";
import { CLUB_PHOTO_MAX_BYTES } from "./club-photo";
import { endClubPhoto } from "./club-photo-server";
import { missingOfficial, orgByCode, orgById, orgPlanOf, teamInfoOf, ORG_COLUMNS, type OrgRow } from "./official-teams-db";
import { drillsDoneLine, planOn, teamLimit, teamRowLine, trainedLine } from "./club-offer";
import { orgDashboardFor, teamFactsOf } from "./org-dashboard-server";
import { teamAwardsFor } from "./team-awards-server";
import {
  OFFICIAL_WORDS,
  ORG_EARNS_LINE,
  cleanAgeGroup,
  cleanOrgName,
  cleanTeamMessage,
  cleanTeamName,
  competitionOn,
  firstOf,
  mayStartOrg,
  messageForWeek,
  messageHeader,
  messagePreview,
  orgCoachLink,
  orgCompetitionLine,
  orgDiscountCode,
  orgPartnerCode,
  orgRanking,
  orgShareText,
  placeLine,
  startTeamDecision,
  targetProgress,
  teamJoinMode,
  teamMessageWeek,
  teamShareText,
  weekTimedMinutes,
  TEAMS_PER_COACH,
  type AppCoachTeam,
  type AppDirectedOrg,
  type AppOfficial,
  type AppOfficialAnswer,
  type AppTeamBits,
  type AppTeamCard,
  type AppTeamManage,
  type OfficialCompetition,
  type OfficialMessage,
  type OfficialOrgFace,
  type OfficialShare,
  type OrgLog,
} from "./official-teams";

const OFFLINE = "That didn't go through. Try again.";
const NOT_READY = OFFICIAL_WORDS.notReady;
type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

// Is 103 applied? (one cheap read; an error is "no")
export async function officialAvailable(admin: Admin): Promise<boolean> {
  return (await teamInfoOf(admin, [])).available;
}

// ---- Small reads ----------------------------------------------------------------

async function orgsDirectedBy(admin: Admin, profileId: string): Promise<OrgRow[]> {
  const { data, error } = await admin
    .from("elite_orgs")
    .select(ORG_COLUMNS)
    .eq("director_profile_id", profileId)
    .is("archived_at", null)
    .order("created_at");
  return error ? [] : ((data as OrgRow[] | null) ?? []);
}

type TeamRow = { id: string; name: string; join_code: string; org_id: string; age_group: string | null; archived_at: string | null };
const TEAM_COLUMNS = "id, name, join_code, org_id, age_group, archived_at";

async function teamsOfOrg(admin: Admin, orgId: string): Promise<TeamRow[]> {
  const { data, error } = await admin
    .from("elite_tracker_clubs")
    .select(TEAM_COLUMNS)
    .eq("org_id", orgId)
    .eq("club_type", "team")
    .is("archived_at", null)
    .order("created_at");
  return error ? [] : ((data as TeamRow[] | null) ?? []);
}

async function teamById(admin: Admin, id: string): Promise<TeamRow | null> {
  const { data, error } = await admin.from("elite_tracker_clubs").select(TEAM_COLUMNS).eq("id", id).eq("club_type", "team").maybeSingle();
  return error ? null : ((data as TeamRow | null) ?? null);
}

// The live teams this account coaches.
export async function teamsCoachedBy(admin: Admin, profileId: string): Promise<TeamRow[]> {
  const coached = await clubsCoachedBy(admin, profileId);
  if (!coached.ids.length) return [];
  const { data, error } = await admin
    .from("elite_tracker_clubs")
    .select(TEAM_COLUMNS)
    .in("id", coached.ids)
    .eq("club_type", "team")
    .is("archived_at", null)
    .order("created_at");
  return error ? [] : ((data as TeamRow[] | null) ?? []);
}

async function isTeamCoach(admin: Admin, profileId: string, teamId: string): Promise<boolean> {
  return (await clubsCoachedBy(admin, profileId)).ids.includes(teamId);
}

async function crestUrls(admin: Admin, orgs: OrgRow[]): Promise<Map<string, string>> {
  const paths = orgs.map((o) => o.crest_path).filter((p): p is string => Boolean(p));
  const signed = paths.length ? await signPhotos(admin, paths) : new Map<string, string>();
  const out = new Map<string, string>();
  for (const o of orgs) if (o.crest_path && signed.get(o.crest_path)) out.set(o.id, signed.get(o.crest_path)!);
  return out;
}

function face(org: OrgRow, crests: Map<string, string>): OfficialOrgFace {
  return { id: org.id, name: org.name, verified: Boolean(org.verified_at), crest: crests.get(org.id) ?? null };
}

function orgShare(org: OrgRow): OfficialShare {
  return { code: org.code, link: orgCoachLink(APP_URL, org.code), text: orgShareText({ name: org.name, code: org.code, appUrl: APP_URL }) };
}
function teamShare(team: { name: string; join_code: string }): OfficialShare {
  return { code: team.join_code, link: clubLink(APP_URL, team.join_code), text: teamShareText({ name: team.name, code: team.join_code, appUrl: APP_URL }) };
}

// This week's timed minutes of each team (players only, never its coach).
async function teamWeeks(admin: Admin, teams: TeamRow[], today: string): Promise<{ id: string; name: string; players: number; minutes: number; memberIds: string[] }[]> {
  const out = [];
  const { monday, sunday } = weekOf(today);
  for (const t of teams) {
    const ids = (await membersOf(admin, t.id)).map((m) => m.profile_id);
    const logs = ids.length ? ((await entriesOf(admin, ids, monday, sunday)) as unknown as OrgLog[]) : [];
    out.push({ id: t.id, name: t.name, players: ids.length, minutes: weekTimedMinutes(logs, new Set(ids), today), memberIds: ids });
  }
  return out;
}

async function competitionOf(admin: Admin, org: OrgRow, today: string, mineId?: string | null): Promise<OfficialCompetition> {
  const teams = await teamsOfOrg(admin, org.id);
  const weeks = await teamWeeks(admin, teams, today);
  const on = competitionOn(teams.length);
  return { on, line: orgCompetitionLine(teams.length, org.name), rows: on ? orgRanking(weeks, mineId) : [] };
}

// The pinned message of this week, for a team's page or card.
async function messageOf(admin: Admin, team: { id: string }, today: string, teamMinutes: number): Promise<OfficialMessage | null> {
  const { data, error } = await admin
    .from("elite_team_messages")
    .select("id, week_monday, body, target_minutes, posted_by, removed_at")
    .eq("team_id", team.id)
    .eq("week_monday", teamMessageWeek(today))
    .maybeSingle();
  if (error) return null;
  const row = messageForWeek(data as { id: string; week_monday: string; body: string; target_minutes: number | null; posted_by: string | null; removed_at: string | null } | null, today);
  if (!row) return null;
  const names = row.posted_by ? await fullNamesOf(admin, [row.posted_by]) : new Map<string, string>();
  return {
    id: row.id,
    header: messageHeader(names.get(row.posted_by ?? "") ?? ""),
    body: row.body,
    progress: targetProgress(teamMinutes, row.target_minutes),
  };
}

// ---- The Clubs tab: Official ------------------------------------------------------

const NOTHING: AppOfficial = { available: false, team: null, club: null, coaching: [], directing: [], canStartOrg: false, canStartTeam: false };

export async function appOfficialFor(viewer: Viewer, today: string): Promise<AppOfficial> {
  if (viewer.demo || viewer.role !== "player") return NOTHING;
  const admin = createServiceClient();
  if (!admin) return NOTHING;
  const me = viewer.profile.id;
  const mine = await clubIdsOf(admin, me);
  const info = await teamInfoOf(admin, mine);
  if (!info.available) return NOTHING;
  const [directed, coached] = await Promise.all([orgsDirectedBy(admin, me), teamsCoachedBy(admin, me)]);

  // the orgs behind everything on this screen, read once
  const orgIds = new Set<string>([...directed.map((o) => o.id), ...coached.map((t) => t.org_id), ...[...info.byId.values()].map((t) => t.orgId)]);
  const orgs = new Map<string, OrgRow>();
  for (const id of orgIds) {
    const o = directed.find((d) => d.id === id) ?? (await orgById(admin, id));
    if (o) orgs.set(id, o);
  }
  const crests = await crestUrls(admin, [...orgs.values()]);

  // MY TEAM (a player is on one at most)
  let team: AppTeamCard | null = null;
  let club: AppOfficial["club"] = null;
  const myTeamId = mine.find((id) => info.byId.has(id));
  if (myTeamId) {
    const row = await teamById(admin, myTeamId);
    const org = row ? orgs.get(row.org_id) : undefined;
    if (row && org && !row.archived_at) {
      const [week] = await teamWeeks(admin, [row], today);
      const { monday, sunday } = weekOf(today);
      const logs = week.memberIds.length ? ((await entriesOf(admin, week.memberIds, monday, sunday)) as unknown as OrgLog[]) : [];
      const each = week.memberIds.map((id) => ({ id, minutes: weekTimedMinutes(logs, new Set([id]), today) })).sort((a, b) => b.minutes - a.minutes);
      const at = each.findIndex((e) => e.id === me);
      const myMinutes = at >= 0 ? each[at].minutes : 0;
      const place = myMinutes > 0 ? each.filter((e) => e.minutes > myMinutes).length + 1 : null;
      team = {
        id: row.id,
        name: row.name,
        ageGroup: row.age_group,
        org: face(org, crests),
        message: await messageOf(admin, row, today, week.minutes),
        players: week.players,
        weekTime: fmtDuration(week.minutes),
        place: place ? placeLine(place, week.players) : null,
        awards: await teamAwardsFor(admin, row.id, today).catch(() => []),
      };
      club = { ...face(org, crests), competition: await competitionOf(admin, org, today, row.id), coachShare: orgShare(org) };
    }
  }

  // TEAMS I COACH
  const coaching: AppCoachTeam[] = [];
  for (const t of coached) {
    const org = orgs.get(t.org_id);
    if (!org) continue;
    const [members, waiting, msg] = await Promise.all([
      membersOf(admin, t.id),
      admin.from("elite_tracker_club_requests").select("club_id", { count: "exact", head: true }).eq("club_id", t.id),
      admin.from("elite_team_messages").select("id").eq("team_id", t.id).eq("week_monday", teamMessageWeek(today)).is("removed_at", null).maybeSingle(),
    ]);
    const [f] = await teamFactsOf(admin, [t], today).catch(() => []);
    coaching.push({
      id: t.id,
      name: t.name,
      ageGroup: t.age_group,
      org: face(org, crests),
      players: members.length,
      waiting: waiting.count ?? 0,
      messageSet: Boolean(msg.data),
      share: teamShare(t),
      ...(f ? { facts: { ...f, line: teamRowLine(f), trainedLine: trainedLine(f.trained, f.players), drillsLine: drillsDoneLine(f) } } : {}),
    });
  }

  // CLUBS I DIRECT
  const directing: AppDirectedOrg[] = [];
  for (const o of directed) {
    const teams = await teamsOfOrg(admin, o.id);
    const weeks = await teamWeeks(admin, teams, today);
    const on = competitionOn(teams.length);
    directing.push({
      ...face(o, crests),
      code: o.code,
      share: orgShare(o),
      teams: teams.map((t, i) => ({ id: t.id, name: t.name, ageGroup: t.age_group, players: weeks[i].players })),
      competition: { on, line: orgCompetitionLine(teams.length, o.name), rows: on ? orgRanking(weeks) : [] },
      earnsLine: ORG_EARNS_LINE,
      dashboard: await orgDashboardFor(admin, o, teams, true, today),
    });
  }

  return {
    available: true,
    team,
    club,
    coaching,
    directing,
    canStartOrg: mayStartOrg(directed.length),
    canStartTeam: coached.length < TEAMS_PER_COACH,
  };
}

// What a team's page adds for its players (and its coach): the club behind
// it and this week's pinned message. null for a crew, or before 103.
export async function teamBitsFor(clubId: string, today: string): Promise<AppTeamBits | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const team = await teamById(admin, clubId);
  if (!team) return null;
  const org = await orgById(admin, team.org_id);
  if (!org) return null;
  const crests = await crestUrls(admin, [org]);
  const [week] = await teamWeeks(admin, [team], today);
  return { org: face(org, crests), ageGroup: team.age_group, message: await messageOf(admin, team, today, week.minutes) };
}

// ---- The public coach link and the link previews ---------------------------------------

// The club behind a coach link (/team?org=CODE): its name, code and crest.
// Public by design: the name and the code are what the director sends.
export async function orgBadgeForCode(code: string): Promise<{ id: string; name: string; code: string; crest: string | null } | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const org = await orgByCode(admin, code);
  if (!org || org.archived_at) return null;
  return { id: org.id, name: org.name, code: org.code, crest: (await crestUrls(admin, [org])).get(org.id) ?? null };
}

// A team's invite preview carries its club's crest (never a player).
export async function teamOrgBadge(clubId: string): Promise<{ id: string; name: string; crest: string | null } | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const team = await teamById(admin, clubId);
  const org = team ? await orgById(admin, team.org_id) : null;
  if (!org || org.archived_at) return null;
  return { id: org.id, name: org.name, crest: (await crestUrls(admin, [org])).get(org.id) ?? null };
}

// ---- Starting a club (the director) -------------------------------------------------

export async function createOrg(viewer: Viewer, rawName: unknown): Promise<AppOfficialAnswer> {
  const name = cleanOrgName(rawName);
  if (!name) return fail("Give the organization a name of up to 40 letters, with no links and nothing offensive.");
  const admin = createServiceClient();
  if (!admin || viewer.demo) return fail(OFFLINE);
  if (!(await officialAvailable(admin))) return fail(NOT_READY);
  if (!mayStartOrg((await orgsDirectedBy(admin, viewer.profile.id)).length)) return fail(OFFICIAL_WORDS.orgTooMany);
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newReferralCode();
    const { data, error } = await admin
      .from("elite_orgs")
      .insert({ name, code, director_profile_id: viewer.profile.id, created_by: viewer.profile.id })
      .select(ORG_COLUMNS)
      .single();
    if (!error && data) {
      const org = data as OrgRow;
      return { ok: true, id: org.id, code: org.code, org: face(org, new Map()), share: orgShare(org) };
    }
    if (error && missingOfficial(error)) return fail(NOT_READY);
  }
  return fail(OFFLINE);
}

async function directedOrg(admin: Admin, viewer: Viewer, orgId: string): Promise<OrgRow | null> {
  const org = await orgById(admin, orgId);
  return org && !org.archived_at && org.director_profile_id === viewer.profile.id ? org : null;
}

export async function renameOrg(viewer: Viewer, orgId: string, rawName: unknown): Promise<AppOfficialAnswer> {
  const name = cleanOrgName(rawName);
  if (!name) return fail("Give the organization a name of up to 40 letters, with no links and nothing offensive.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await directedOrg(admin, viewer, orgId);
  if (!org) return fail("Only the director can do that.");
  const { error } = await admin.from("elite_orgs").update({ name }).eq("id", org.id);
  return error ? fail(OFFLINE) : { ok: true };
}

// A new club code: the old code and link stop working; teams already made stay.
export async function newOrgCode(viewer: Viewer, orgId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await directedOrg(admin, viewer, orgId);
  if (!org) return fail("Only the director can do that.");
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newReferralCode();
    const { error } = await admin.from("elite_orgs").update({ code }).eq("id", org.id);
    if (!error) return { ok: true, code, share: orgShare({ ...org, code }) };
  }
  return fail(OFFLINE);
}

// The director removes a team: it ends (its players keep their training).
export async function removeOrgTeam(viewer: Viewer, orgId: string, teamId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await directedOrg(admin, viewer, orgId);
  if (!org) return fail("Only the director can do that.");
  const team = await teamById(admin, teamId);
  if (!team || team.org_id !== org.id) return fail("That team is not in your organization.");
  const { error } = await admin.from("elite_tracker_clubs").update({ archived_at: new Date().toISOString() }).eq("id", team.id).is("archived_at", null);
  if (error) return fail(OFFLINE);
  // the team has ended, and its photo goes with it (094)
  await endClubPhoto(admin, team.id);
  return { ok: true };
}

// The club's crest, set by its director: the club photo pattern (a small
// whole JPEG, where and when removed by the route, a fresh file in the
// club's own folder of the private bucket, the old file deleted after).
export async function saveOrgCrest(viewer: Viewer, orgId: string, photo: Uint8Array): Promise<"ok" | "not_director" | "bad" | "unavailable" | "error"> {
  const admin = createServiceClient();
  if (!admin) return "error";
  if (!looksLikeJpeg(photo) || photo.length > CLUB_PHOTO_MAX_BYTES) return "bad";
  if (!(await officialAvailable(admin))) return "unavailable";
  const org = await directedOrg(admin, viewer, orgId);
  if (!org) return "not_director";
  const path = `orgs/${org.id}/crest-${crypto.randomUUID()}.jpg`;
  const up = await admin.storage.from(POST_BUCKET).upload(path, photo, { contentType: "image/jpeg", upsert: false });
  if (up.error) return "error";
  const { error } = await admin.from("elite_orgs").update({ crest_path: path }).eq("id", org.id).eq("director_profile_id", viewer.profile.id);
  if (error) {
    await admin.storage.from(POST_BUCKET).remove([path]).catch(() => undefined);
    return "error";
  }
  if (org.crest_path) await admin.storage.from(POST_BUCKET).remove([org.crest_path]).catch(() => undefined);
  return "ok";
}

// ---- Starting a team (a coach) ---------------------------------------------------------

// Step 1 of Start a team: the club behind a typed code (its name and crest,
// so the coach sees the right club before naming the team).
export async function orgForCode(code: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  if (!(await officialAvailable(admin))) return fail(NOT_READY);
  const org = await orgByCode(admin, code);
  if (!org) return fail(OFFICIAL_WORDS.orgCodeNone);
  if (org.archived_at) return fail(OFFICIAL_WORDS.orgEnded);
  return { ok: true, org: face(org, await crestUrls(admin, [org])) };
}

export async function startTeam(viewer: Viewer, input: { code: string; name: unknown; age: unknown }): Promise<AppOfficialAnswer> {
  const name = cleanTeamName(input.name);
  if (!name) return fail("Give the team a name of up to 40 letters, with no links and nothing offensive.");
  const age = cleanAgeGroup(input.age);
  if (age === false) return fail(OFFICIAL_WORDS.ageBad);
  const admin = createServiceClient();
  if (!admin || viewer.demo) return fail(OFFLINE);
  if (!(await officialAvailable(admin))) return fail(NOT_READY);
  const org = await orgByCode(admin, input.code);
  const coached = await teamsCoachedBy(admin, viewer.profile.id);
  const decision = startTeamDecision({ org: org ? { archived: Boolean(org.archived_at) } : null, teamsCoached: coached.length });
  if (decision === "no_org") return fail(OFFICIAL_WORDS.orgCodeNone);
  if (decision === "org_ended") return fail(OFFICIAL_WORDS.orgEnded);
  if (decision === "too_many") return fail(OFFICIAL_WORDS.teamTooMany);
  // THE CLUB PASS (118): a paid club makes teams up to its plan (club-offer.ts)
  const limit = teamLimit(planOn(await orgPlanOf(admin, org!.id)), (await teamsOfOrg(admin, org!.id)).length);
  if (!limit.ok) return fail(limit.line);
  let made: TeamRow | null = null;
  for (let attempt = 0; attempt < 4 && !made; attempt++) {
    const { data, error } = await admin
      .from("elite_tracker_clubs")
      .insert({
        name,
        join_code: newReferralCode(),
        kind: "coach", // no captain: the team's coach lets players in
        captain_id: null,
        created_by: viewer.profile.id,
        club_type: "team",
        org_id: org!.id,
        age_group: age,
      })
      .select(TEAM_COLUMNS)
      .single();
    if (error && missingOfficial(error)) return fail(NOT_READY);
    if (!error && data) made = data as TeamRow;
  }
  if (!made) return fail(OFFLINE);
  // the one who made it coaches it (102), and is never a member
  const { error } = await admin.from("elite_club_coaches").insert({ club_id: made.id, profile_id: viewer.profile.id, added_by: viewer.profile.id });
  if (error) {
    await admin.from("elite_tracker_clubs").delete().eq("id", made.id);
    return fail(missingCoachTable(error) ? NOT_READY : OFFLINE);
  }
  return { ok: true, id: made.id, code: made.join_code, share: teamShare(made), org: face(org!, await crestUrls(admin, [org!])) };
}

// ---- Joining a team -------------------------------------------------------------------

// The perk of a verified club: its partner code on the player's account,
// by the affiliate program's own rules (one code an account, never over
// another, never after a first payment; 099's lock holds). A player reads
// it as "Loudoun FC players get 10% off Strive Elite".
export async function applyOrgPerk(admin: Admin, profileId: string, org: OrgRow | null): Promise<boolean> {
  if (!org) return false;
  const aff = org.affiliate_code ? await affiliateByCode(admin, org.affiliate_code) : null;
  const code = orgDiscountCode({ verified: Boolean(org.verified_at), affiliateCode: org.affiliate_code, affiliateActive: Boolean(aff?.active) });
  if (!code) return false;
  const { data } = await admin.from("elite_profiles").select("email").eq("id", profileId).maybeSingle();
  const res = await attachAffiliate(profileId, code, "link", (data as { email: string | null } | null)?.email ?? null);
  return res.ok;
}

// A team's link or code: a verified club's team takes the player at once;
// any other team asks its coach. Called from requestClub (tracker-server.ts)
// after the join rule said yes.
export async function requestTeam(profileId: string, club: ClubRow): Promise<ClubRequestResult> {
  const admin = createServiceClient();
  if (!admin) return "error";
  const { data: ban } = await admin.from("elite_tracker_club_bans").select("club_id").eq("club_id", club.id).eq("profile_id", profileId).maybeSingle();
  if (ban) return "removed";
  const team = await teamById(admin, club.id);
  const org = team ? await orgById(admin, team.org_id) : null;
  if (teamJoinMode(org ? { verified: Boolean(org.verified_at) } : null) === "instant") {
    const joined = await joinClub(profileId, club);
    if (joined === "ok") await applyOrgPerk(admin, profileId, org).catch(() => false);
    return joined;
  }
  const { count } = await admin.from("elite_tracker_club_requests").select("club_id", { count: "exact", head: true }).eq("profile_id", profileId);
  if ((count ?? 0) >= CLUB_REQUESTS_PENDING_MAX) return "requests_full";
  const { error } = await admin
    .from("elite_tracker_club_requests")
    .upsert({ club_id: club.id, profile_id: profileId }, { onConflict: "club_id,profile_id", ignoreDuplicates: true });
  return error ? "error" : "requested";
}

// Who lets a player onto a club before they tap: null for a crew (its
// captain or the coaches, the caller knows which), otherwise the team's
// own rule (teamJoinMode). One read of the team and its organization.
export async function teamEntryFor(clubId: string): Promise<"team_instant" | "team_coach" | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const team = await teamById(admin, clubId).catch(() => null);
  if (!team) return null;
  const org = await orgById(admin, team.org_id).catch(() => null);
  return teamJoinMode(org ? { verified: Boolean(org.verified_at) } : null) === "instant" ? "team_instant" : "team_coach";
}

// The words after a team's code was typed: on the team now, or asked.
export async function teamJoinLine(profileId: string, clubId: string, name: string): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  if (!(await teamInfoOf(admin, [clubId])).byId.has(clubId)) return null;
  return (await clubIdsOf(admin, profileId)).includes(clubId) ? OFFICIAL_WORDS.teamJoined(name) : OFFICIAL_WORDS.teamAskSent(name);
}

// ---- The coach's own team screen --------------------------------------------------------

async function coachedTeam(admin: Admin, viewer: Viewer, teamId: string): Promise<TeamRow | null> {
  const team = await teamById(admin, teamId);
  if (!team || team.archived_at) return null;
  return (await isTeamCoach(admin, viewer.profile.id, team.id)) ? team : null;
}

const NOT_COACH = "Only the team's coach can do that.";

export async function teamManageFor(viewer: Viewer, teamId: string, today: string): Promise<AppTeamManage | null> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return null;
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return null;
  const org = await orgById(admin, team.org_id);
  if (!org) return null;
  const members = (await membersOf(admin, team.id)).map((m) => m.profile_id);
  const { data: reqs } = await admin.from("elite_tracker_club_requests").select("profile_id, created_at").eq("club_id", team.id).order("created_at", { ascending: false }).limit(50);
  const reqIds = ((reqs as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id);
  const [names, photos, crests] = await Promise.all([namesOf(admin, [...members, ...reqIds]), avatarsOf(admin, members), crestUrls(admin, [org])]);
  const week = teamMessageWeek(today);
  const { data: msgs } = await admin
    .from("elite_team_messages")
    .select("week_monday, body, target_minutes, removed_at")
    .eq("team_id", team.id)
    .order("week_monday", { ascending: false })
    .limit(2);
  const rows = ((msgs as { week_monday: string; body: string; target_minutes: number | null; removed_at: string | null }[] | null) ?? []).filter((m) => !m.removed_at);
  const now = rows.find((m) => m.week_monday === week);
  const last = rows.find((m) => m.week_monday < week);
  const named = (id: string) => names.get(id) ?? "A teammate";
  return {
    id: team.id,
    name: team.name,
    ageGroup: team.age_group,
    org: face(org, crests),
    share: teamShare(team),
    players: members.map((id) => ({ id, name: named(id), initials: initialsOf(named(id)), photo: photos.get(id) ?? null })),
    requests: reqIds.map((id) => ({ id, name: named(id), initials: initialsOf(named(id)) })),
    message: now ? { body: now.body, target: now.target_minutes } : null,
    lastWeek: last ? { body: last.body, target: last.target_minutes } : null,
  };
}

export async function answerTeamRequest(viewer: Viewer, teamId: string, playerId: string, accept: boolean): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  const { data: req } = await admin.from("elite_tracker_club_requests").select("profile_id").eq("club_id", team.id).eq("profile_id", playerId).maybeSingle();
  if (!req) return fail("That request is gone.");
  await admin.from("elite_tracker_club_requests").delete().eq("club_id", team.id).eq("profile_id", playerId);
  if (!accept) return { ok: true };
  const club = await clubById(admin, team.id);
  if (!club) return fail(OFFLINE);
  const joined = await joinClub(playerId, club);
  if (joined === "ok") await applyOrgPerk(admin, playerId, await orgById(admin, team.org_id)).catch(() => false);
  if (joined === "ok" || joined === "already") return { ok: true };
  if (joined === "on_a_team") return fail("That player is on another team already.");
  if (joined === "full") return fail(OFFICIAL_WORDS.teamFull);
  return fail(OFFLINE);
}

export async function removeTeamPlayer(viewer: Viewer, teamId: string, playerId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  const { error } = await admin.from("elite_tracker_club_members").delete().eq("club_id", team.id).eq("profile_id", playerId);
  if (error) return fail(OFFLINE);
  // the team's link does not let the player back in (071)
  await admin.from("elite_tracker_club_bans").upsert({ club_id: team.id, profile_id: playerId }, { onConflict: "club_id,profile_id", ignoreDuplicates: true });
  return { ok: true };
}

export async function renameTeam(viewer: Viewer, teamId: string, rawName: unknown): Promise<AppOfficialAnswer> {
  const name = cleanTeamName(rawName);
  if (!name) return fail("Give the team a name of up to 40 letters, with no links and nothing offensive.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  const { error } = await admin.from("elite_tracker_clubs").update({ name }).eq("id", team.id);
  return error ? fail(OFFLINE) : { ok: true };
}

export async function newTeamCode(viewer: Viewer, teamId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newReferralCode();
    const { error } = await admin.from("elite_tracker_clubs").update({ join_code: code }).eq("id", team.id);
    if (!error) return { ok: true, code, share: teamShare({ name: team.name, join_code: code }) };
  }
  return fail(OFFLINE);
}

export async function endTeam(viewer: Viewer, teamId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  const { error } = await admin.from("elite_tracker_clubs").update({ archived_at: new Date().toISOString() }).eq("id", team.id);
  if (error) return fail(OFFLINE);
  await endClubPhoto(admin, team.id);
  return { ok: true };
}

// ---- The pinned message -------------------------------------------------------------------

// Post (or replace) this week's message. The FIRST post of a week sends ONE
// notification to the team's players: the claim is notified_at, set only
// where it is still empty, so a replacement, a retry or a second tap sends
// nothing. The coach is never sent it.
export async function postTeamMessage(viewer: Viewer, teamId: string, rawBody: unknown, rawTarget: unknown, today: string): Promise<AppOfficialAnswer> {
  const clean = cleanTeamMessage(rawBody, rawTarget);
  if (!clean.ok) return fail(clean.error);
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const team = await coachedTeam(admin, viewer, teamId);
  if (!team) return fail(NOT_COACH);
  const week = teamMessageWeek(today);
  const { data: saved, error } = await admin
    .from("elite_team_messages")
    .upsert(
      { team_id: team.id, week_monday: week, body: clean.body, target_minutes: clean.target, posted_by: viewer.profile.id, posted_at: new Date().toISOString(), removed_at: null },
      { onConflict: "team_id,week_monday" }
    )
    .select("id")
    .single();
  if (error || !saved) return fail(missingOfficial(error) ? NOT_READY : OFFLINE);
  const id = (saved as { id: string }).id;
  const { data: claimed } = await admin.from("elite_team_messages").update({ notified_at: new Date().toISOString() }).eq("id", id).is("notified_at", null).select("id");
  const first = Boolean(claimed?.length);
  if (first) {
    const names = await fullNamesOf(admin, [viewer.profile.id]);
    const notice = teamMessageNotice({ coachFirst: firstOf(names.get(viewer.profile.id) ?? ""), teamId: team.id, messageId: id, preview: messagePreview(clean.body) });
    for (const m of await membersOf(admin, team.id)) {
      if (m.profile_id !== viewer.profile.id) await notifyProfile(m.profile_id, notice).catch(() => undefined);
    }
  }
  return { ok: true, id, first, line: first ? OFFICIAL_WORDS.pinSaved : OFFICIAL_WORDS.pinReplaced };
}

// A player reports this week's message: it goes to the staff queue on
// /coach/free and texts the coaches once per message.
export async function reportTeamMessage(viewer: Viewer, messageId: string): Promise<AppOfficialAnswer> {
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const { data } = await admin.from("elite_team_messages").select("id, team_id, body").eq("id", messageId).maybeSingle();
  const msg = data as { id: string; team_id: string; body: string } | null;
  if (!msg) return fail("That message is gone.");
  if (!(await clubIdsOf(admin, viewer.profile.id)).includes(msg.team_id)) return fail("Only the team's players can report its message.");
  const { data: before } = await admin.from("elite_team_message_reports").select("message_id").eq("message_id", msg.id).limit(1);
  const { error } = await admin
    .from("elite_team_message_reports")
    .upsert({ message_id: msg.id, reporter_id: viewer.profile.id }, { onConflict: "message_id,reporter_id", ignoreDuplicates: true });
  if (error) return fail(OFFLINE);
  if (!before?.length) await textCoaches(`A team coach's message was reported. Look at it on /coach/free: "${messagePreview(msg.body)}"`).catch(() => 0);
  return { ok: true, line: OFFICIAL_WORDS.reported };
}

// ---- Strive staff (/coach/free) ----------------------------------------------------------------

export type StaffOrgs = {
  available: boolean;
  orgs: {
    id: string;
    name: string;
    code: string;
    director: { name: string; email: string } | null;
    verified: boolean;
    partnerCode: string | null;
    ended: boolean;
    teams: { id: string; name: string; players: number }[];
    players: number;
  }[];
  reported: { id: string; team: string; body: string; reports: number }[];
};

export async function getOrgsOverview(): Promise<StaffOrgs> {
  const admin = createServiceClient();
  if (!admin) return { available: false, orgs: [], reported: [] };
  const { data, error } = await admin.from("elite_orgs").select(ORG_COLUMNS).order("created_at", { ascending: false }).limit(500);
  if (error) return { available: false, orgs: [], reported: [] };
  const orgs = (data as OrgRow[] | null) ?? [];
  const directorIds = orgs.map((o) => o.director_profile_id).filter((x): x is string => Boolean(x));
  const people = new Map<string, { name: string; email: string }>();
  for (let i = 0; i < directorIds.length; i += 200) {
    const { data: p } = await admin.from("elite_profiles").select("id, full_name, email").in("id", directorIds.slice(i, i + 200));
    for (const r of (p as { id: string; full_name: string | null; email: string | null }[] | null) ?? []) people.set(r.id, { name: r.full_name ?? "", email: r.email ?? "" });
  }
  const out: StaffOrgs["orgs"] = [];
  for (const o of orgs) {
    const teams = await teamsOfOrg(admin, o.id);
    const counts = await Promise.all(teams.map(async (t) => (await membersOf(admin, t.id)).length));
    out.push({
      id: o.id,
      name: o.name,
      code: o.code,
      director: o.director_profile_id ? people.get(o.director_profile_id) ?? null : null,
      verified: Boolean(o.verified_at),
      partnerCode: o.affiliate_code,
      ended: Boolean(o.archived_at),
      teams: teams.map((t, i) => ({ id: t.id, name: t.name, players: counts[i] })),
      players: counts.reduce((s, n) => s + n, 0),
    });
  }
  const { data: reps } = await admin.from("elite_team_message_reports").select("message_id").is("closed_at", null).limit(500);
  const counts = new Map<string, number>();
  for (const r of (reps as { message_id: string }[] | null) ?? []) counts.set(r.message_id, (counts.get(r.message_id) ?? 0) + 1);
  const reported: StaffOrgs["reported"] = [];
  if (counts.size) {
    const { data: msgs } = await admin.from("elite_team_messages").select("id, team_id, body, removed_at").in("id", [...counts.keys()]);
    for (const m of (msgs as { id: string; team_id: string; body: string; removed_at: string | null }[] | null) ?? []) {
      const team = await clubById(admin, m.team_id);
      reported.push({ id: m.id, team: team?.name ?? "A team", body: m.body, reports: counts.get(m.id) ?? 0 });
    }
  }
  return { available: true, orgs: out, reported };
}

// Verify: the mark, and the club's partner code (made once, kind coach, the
// director's account as its own so it never works on the director). The
// director is added to FirstPromoter like any partner.
export async function verifyOrg(staff: Viewer, orgId: string): Promise<AppOfficialAnswer> {
  if (staff.role === "player") return fail("Only Strive staff can do that.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await orgById(admin, orgId);
  if (!org || org.archived_at) return fail("That organization is not there any more.");
  return verifyOrgRow(admin, org, staff.profile.id);
}

// The verify itself, for staff (above) and for a paid Club Pass (118,
// club-pass-server.ts: "paying verifies the club"). `by` is the staff
// account, or null when the payment did it.
export async function verifyOrgRow(admin: Admin, org: OrgRow, by: string | null): Promise<AppOfficialAnswer> {
  let code = org.affiliate_code;
  let line: string | undefined;
  if (code) {
    await admin.from("elite_affiliates").update({ active: true }).eq("code", code);
  } else {
    const { data: d } = org.director_profile_id
      ? await admin.from("elite_profiles").select("email").eq("id", org.director_profile_id).maybeSingle()
      : { data: null };
    const email = (d as { email: string | null } | null)?.email ?? null;
    for (let n = 1; n <= 99 && !code; n++) {
      const tryCode = orgPartnerCode(org.name, n) ?? (n === 1 ? org.code : `${org.code}${n}`);
      const { error } = await admin.from("elite_affiliates").insert({
        code: tryCode,
        name: org.name.slice(0, 60).padEnd(2, " "),
        kind: "coach",
        email,
        profile_id: org.director_profile_id,
        created_by: by,
      });
      if (!error) code = tryCode;
      else if (error.code !== "23505") return fail(OFFLINE);
    }
    if (!code) return fail(OFFLINE);
    if (email) {
      const fp = await addPromoter({ email, name: org.name, code }).catch(() => ({ done: "failed" as const }));
      line = fp.done === "added" ? "Added to FirstPromoter. The director gets an email to set up how the club gets paid." : "Saved here. Add the director to FirstPromoter by hand.";
    } else line = "Saved here. The director has no email, so add the club to FirstPromoter by hand.";
  }
  const { error } = await admin.from("elite_orgs").update({ ...(org.verified_at ? {} : { verified_at: new Date().toISOString(), verified_by: by }), affiliate_code: code }).eq("id", org.id);
  return error ? fail(OFFLINE) : { ok: true, code: code ?? undefined, line };
}

// Unverify: the mark goes and no new player gets the perk; the partner code
// is switched off (a player who already has it keeps the discount on a
// running subscription, the affiliate program's own rule).
export async function unverifyOrg(staff: Viewer, orgId: string): Promise<AppOfficialAnswer> {
  if (staff.role === "player") return fail("Only Strive staff can do that.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await orgById(admin, orgId);
  if (!org) return fail("That club is not there any more.");
  if (org.affiliate_code) await admin.from("elite_affiliates").update({ active: false }).eq("code", org.affiliate_code);
  const { error } = await admin.from("elite_orgs").update({ verified_at: null, verified_by: null }).eq("id", org.id);
  return error ? fail(OFFLINE) : { ok: true };
}

// Remove: the club and every team in it end. Players keep their training.
export async function removeOrg(staff: Viewer, orgId: string): Promise<AppOfficialAnswer> {
  if (staff.role === "player") return fail("Only Strive staff can do that.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const org = await orgById(admin, orgId);
  if (!org) return fail("That club is not there any more.");
  const now = new Date().toISOString();
  if (org.affiliate_code) await admin.from("elite_affiliates").update({ active: false }).eq("code", org.affiliate_code);
  for (const t of await teamsOfOrg(admin, org.id)) {
    await admin.from("elite_tracker_clubs").update({ archived_at: new Date().toISOString() }).eq("id", t.id).is("archived_at", null);
    await endClubPhoto(admin, t.id);
  }
  const { error } = await admin.from("elite_orgs").update({ archived_at: now, verified_at: null }).eq("id", org.id);
  return error ? fail(OFFLINE) : { ok: true };
}

export async function removeTeamMessage(staff: Viewer, messageId: string, remove: boolean): Promise<AppOfficialAnswer> {
  if (staff.role === "player") return fail("Only Strive staff can do that.");
  const admin = createServiceClient();
  if (!admin) return fail(OFFLINE);
  const now = new Date().toISOString();
  if (remove) await admin.from("elite_team_messages").update({ removed_at: now }).eq("id", messageId);
  const { error } = await admin.from("elite_team_message_reports").update({ closed_at: now }).eq("message_id", messageId).is("closed_at", null);
  return error ? fail(OFFLINE) : { ok: true };
}
