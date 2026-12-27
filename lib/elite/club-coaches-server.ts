// CLUB COACHES AND THE COACH VIEW, read and written with the service
// client (lib/elite/club-coaches.ts has the rules and the words).
//
// FAIL CLOSED. Until migration 102 is applied elite_club_coaches is not
// there: then NOBODY is a club coach, no coach view is served (403 to
// everyone but Strive staff), the Clubs tab sends no "You coach" card, no
// club page tells its players a coach sees its training, and the staff's
// Club coaches card says it is not switched on. Any read that fails counts
// the same way: an error never makes anyone a coach.
//
// Every read is for the signed-in viewer, whose id comes from the session,
// never from the phone.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import type { Viewer } from "./session";
import { accountByUsername } from "./account-profile-server";
import { avatarsOf, blocksWith, clubById, fullNamesOf, membersOf } from "./tracker-server";
import { clubPhotosForCoach } from "./club-photo-server";
import { TYPED } from "./training-clock";
import { teamInfoOf } from "./official-teams-db";
import { teamDrillsCompletion } from "./team-drills-server";
import {
  COACH_ADD_REFUSED,
  COACH_VIEW_LINE,
  COACHES_OFF,
  coachAddDecision,
  coachRows,
  coachesLine,
  mayReadCoachView,
  parseCoachHandle,
  periodRange,
  type CoachLog,
  type CoachPeriod,
} from "./club-coaches";
import type { AppClubCoachView, AppCoachingCard } from "./app-contract";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

const TABLE = "elite_club_coaches";

// Postgres "relation does not exist" (42P01) and PostgREST's table missing
// from its schema cache (PGRST205, PGRST200).
export function missingCoachTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || /elite_club_coaches/i.test(error.message ?? "");
}

export type CoachRead = { available: boolean; ids: string[] };

// The accounts coaching one club. available false: 102 is not applied.
export async function coachesOfClub(admin: Admin, clubId: string): Promise<CoachRead> {
  const { data, error } = await admin.from(TABLE).select("profile_id").eq("club_id", clubId).order("created_at").limit(50);
  if (error) return { available: !missingCoachTable(error), ids: [] };
  return { available: true, ids: ((data as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id) };
}

// The clubs one account coaches.
export async function clubsCoachedBy(admin: Admin, profileId: string): Promise<CoachRead> {
  const { data, error } = await admin.from(TABLE).select("club_id").eq("profile_id", profileId).limit(50);
  if (error) return { available: !missingCoachTable(error), ids: [] };
  return { available: true, ids: ((data as { club_id: string }[] | null) ?? []).map((r) => r.club_id) };
}

// The line a club's members read on its page, or null (no coaches, or 102
// not applied).
export async function coachesLineFor(admin: Admin, clubId: string): Promise<string | null> {
  const coaches = await coachesOfClub(admin, clubId);
  if (!coaches.ids.length) return null;
  const names = await fullNamesOf(admin, coaches.ids);
  return coachesLine(coaches.ids.map((id) => names.get(id) ?? ""));
}

// "You coach <club>" cards for the Clubs tab. null: 102 is not applied
// (the field is then not sent at all).
export async function coachingCardsFor(viewer: Viewer): Promise<AppCoachingCard[] | null> {
  if (viewer.demo || viewer.role !== "player") return null;
  const admin = createServiceClient();
  if (!admin) return null;
  const mine = await clubsCoachedBy(admin, viewer.profile.id);
  if (!mine.available || mine.ids.length === 0) return null;
  // a team this account coaches (103) is under Official, never here
  const teams = (await teamInfoOf(admin, mine.ids)).byId;
  const ids = mine.ids.filter((id) => !teams.has(id));
  if (ids.length === 0) return null;
  const [clubs, logos] = await Promise.all([Promise.all(ids.map((id) => clubById(admin, id))), clubPhotosForCoach(admin, ids)]);
  const cards: AppCoachingCard[] = [];
  for (const c of clubs) {
    if (!c || c.archived_at) continue;
    const members = await membersOf(admin, c.id);
    cards.push({
      id: c.id,
      name: c.name,
      members: members.length,
      ...(c.kind === "coach" ? { byCoach: true } : {}),
      ...(logos.get(c.id) ? { clubPhoto: logos.get(c.id)! } : {}),
    });
  }
  return cards.sort((a, b) => a.name.localeCompare(b.name));
}

// Whether this viewer may read this club's coach view.
export async function mayReadCoachViewFor(admin: Admin, viewer: Viewer, clubId: string): Promise<boolean> {
  if (viewer.role !== "player") return true;
  if (viewer.emailDue) return false;
  const mine = await clubsCoachedBy(admin, viewer.profile.id);
  return mayReadCoachView({ role: viewer.role, clubId, coachOf: new Set(mine.ids) });
}

// The last day each of these accounts timed training, for the ones the
// period's rows did not already answer. One small read each (a club holds
// 30 at most).
async function lastDaysOf(admin: Admin, ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    ids.map(async (id) => {
      const { data } = await admin
        .from("elite_training_logs")
        .select("trained_on")
        .eq("profile_id", id)
        .eq("kind", "training")
        .neq("proof", TYPED)
        .order("trained_on", { ascending: false })
        .limit(1);
      const day = ((data as { trained_on: string }[] | null) ?? [])[0]?.trained_on;
      if (day) out.set(id, day);
    })
  );
  return out;
}

// THE COACH VIEW of one club. "forbidden": the viewer is neither one of its
// coaches nor Strive staff (a member, its captain included, is not a
// coach); "missing": no such club.
export async function clubCoachViewFor(
  viewer: Viewer,
  clubId: string,
  period: CoachPeriod,
  today: string
): Promise<AppClubCoachView | "forbidden" | "missing"> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return "forbidden";
  if (!(await mayReadCoachViewFor(admin, viewer, clubId))) return "forbidden";
  const club = await clubById(admin, clubId);
  if (!club) return "missing";
  const members = await membersOf(admin, clubId);
  const ids = members.map((m) => m.profile_id);
  const { since, until } = periodRange(period, today);
  // only timed training in the period: never gym, never a typed length;
  // only the columns the view sums (no photo, caption or note is read)
  const logs: CoachLog[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const some = ids.slice(i, i + 200);
    logs.push(
      ...(await everyRow<CoachLog>((from, to) =>
        admin
          .from("elite_training_logs")
          .select("id, profile_id, trained_on, minutes, kind, proof")
          .in("profile_id", some)
          .eq("kind", "training")
          .neq("proof", TYPED)
          .gte("trained_on", since)
          .lte("trained_on", until)
          .order("id")
          .range(from, to)
      ))
    );
  }
  const lastDay = new Map<string, string>();
  for (const l of logs) if ((lastDay.get(l.profile_id) ?? "") < l.trained_on) lastDay.set(l.profile_id, l.trained_on);
  const quiet = ids.filter((id) => !lastDay.has(id));
  // a player and this coach blocked one side or the other: the name and
  // the time stay (the club's coach sees the club), the photo does not
  const blocks = viewer.role === "player" ? await blocksWith(admin, viewer.profile.id, ids) : [];
  const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]));
  const [older, names, photos] = await Promise.all([
    lastDaysOf(admin, quiet),
    fullNamesOf(admin, ids),
    avatarsOf(
      admin,
      ids.filter((id) => !blocked.has(id))
    ),
  ]);
  for (const [id, day] of older) lastDay.set(id, day);
  const { rows, totals } = coachRows({
    members: ids.map((id) => ({ id, fullName: names.get(id) ?? "", photo: photos.get(id) ?? null })),
    logs,
    lastDay,
    period,
    today,
  });
  // a team (117): this week's drills and who finished them
  const teamDrills = await teamDrillsCompletion(viewer, club.id).catch(() => null);
  return { id: club.id, name: club.name, period, line: COACH_VIEW_LINE, totals, rows, ...(teamDrills ? { teamDrills } : {}) };
}

// ---- Staff: who coaches which club (/coach/free) ---------------------------

export type StaffClubCoaches = {
  available: boolean;
  clubs: { id: string; name: string; ended: boolean; coaches: { id: string; name: string; email: string }[] }[];
};

export async function getClubCoachesOverview(): Promise<StaffClubCoaches> {
  const admin = createServiceClient();
  if (!admin) return { available: false, clubs: [] };
  const { data: rows, error } = await admin.from(TABLE).select("club_id, profile_id, created_at").order("created_at").limit(2000);
  if (error) return { available: !missingCoachTable(error), clubs: [] };
  const { data: clubRows } = await admin.from("elite_tracker_clubs").select("id, name, archived_at").order("name").limit(2000);
  const list = (rows as { club_id: string; profile_id: string }[] | null) ?? [];
  const people = new Map<string, { name: string; email: string }>();
  const ids = [...new Set(list.map((r) => r.profile_id))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("elite_profiles").select("id, full_name, email").in("id", ids.slice(i, i + 200));
    for (const p of (data as { id: string; full_name: string | null; email: string | null }[] | null) ?? []) {
      people.set(p.id, { name: p.full_name ?? "", email: p.email ?? "" });
    }
  }
  return {
    available: true,
    clubs: ((clubRows as { id: string; name: string; archived_at: string | null }[] | null) ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      ended: Boolean(c.archived_at),
      coaches: list
        .filter((r) => r.club_id === c.id)
        .map((r) => ({ id: r.profile_id, name: people.get(r.profile_id)?.name ?? "", email: people.get(r.profile_id)?.email ?? "" })),
    })),
  };
}

type Fail = { ok: false; error: string };
const OFFLINE = "That didn't go through. Try again.";

// Add a coach to a club. `adder` is the signed-in staff member; the check
// is made again here whoever calls it.
export async function addClubCoach(adder: Viewer, clubId: string, handle: unknown): Promise<{ ok: true; name: string } | Fail> {
  if (adder.role === "player") return { ok: false, error: COACH_ADD_REFUSED.not_staff };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: OFFLINE };
  const parsed = parseCoachHandle(handle);
  if (!parsed) return { ok: false, error: "Type the coach's email or @username." };
  const club = await clubById(admin, clubId);
  if (!club) return { ok: false, error: "That club is not there any more." };
  const existing = await coachesOfClub(admin, clubId);
  if (!existing.available) return { ok: false, error: COACHES_OFF };
  let target: { id: string; role: string; full_name: string } | null = null;
  if (parsed.kind === "email") {
    const { data } = await admin.from("elite_profiles").select("id, role, full_name").eq("email", parsed.value).limit(2);
    const found = (data as { id: string; role: string; full_name: string | null }[] | null) ?? [];
    if (found.length === 1) target = { id: found[0].id, role: found[0].role, full_name: found[0].full_name ?? "" };
  } else {
    const acc = await accountByUsername(admin, parsed.value);
    if (acc === "offline") return { ok: false, error: OFFLINE };
    if (acc) {
      const { data } = await admin.from("elite_profiles").select("role").eq("id", acc.id).maybeSingle();
      target = { id: acc.id, role: (data as { role: string } | null)?.role ?? "", full_name: acc.full_name };
    }
  }
  const decision = coachAddDecision({
    adderRole: adder.role,
    target,
    already: Boolean(target && existing.ids.includes(target.id)),
    count: existing.ids.length,
    ended: Boolean(club.archived_at),
  });
  if (decision !== "ok") return { ok: false, error: COACH_ADD_REFUSED[decision] };
  const { error } = await admin.from(TABLE).insert({ club_id: clubId, profile_id: target!.id, added_by: adder.profile.id });
  if (error) return { ok: false, error: missingCoachTable(error) ? COACHES_OFF : OFFLINE };
  return { ok: true, name: target!.full_name };
}

export async function removeClubCoach(remover: Viewer, clubId: string, profileId: string): Promise<{ ok: true } | Fail> {
  if (remover.role === "player") return { ok: false, error: COACH_ADD_REFUSED.not_staff };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: OFFLINE };
  const { error } = await admin.from(TABLE).delete().eq("club_id", clubId).eq("profile_id", profileId);
  if (error) return { ok: false, error: missingCoachTable(error) ? COACHES_OFF : OFFLINE };
  return { ok: true };
}
