// THE DIRECTOR'S VIEW on the server (Dec 27 2026, Coach Yinka: "Fix the
// club directors view to make more sense and more practical"; the shape
// and the words are club-offer.ts orgDashboardOf). Read with the service
// client for a director or a coach the caller already proved (official-
// teams-server.ts appOfficialFor). Never a player's name for not training:
// only counts, teams and what to do.
import { createServiceClient } from "./supabase/server";
import { APP_URL } from "./app-url";
import { entriesOf, fullNamesOf } from "./tracker-server";
import { firstNameOf, weekOf } from "./tracker";
import { countsOnBoards, type Proof } from "./training-clock";
import { teamDrillsWeek } from "./team-drills";
import { teamAwardsFor } from "./team-awards-server";
import { orgPlanOf, type OrgRow } from "./official-teams-db";
import { orgDashboardOf, planOn, type AppOrgDashboard, type OrgTeamFacts } from "./club-offer";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;
type Team = { id: string; name: string };

// This week's facts of each team: its coach, players, who trained, the
// coach's drills and who did them all.
export async function teamFactsOf(admin: Admin, teams: readonly Team[], today: string): Promise<OrgTeamFacts[]> {
  const { monday, sunday } = weekOf(today);
  const week = teamDrillsWeek(today);
  const out: OrgTeamFacts[] = [];
  for (const t of teams) {
    const [{ data: m }, { data: c }, drills] = await Promise.all([
      admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", t.id),
      admin.from("elite_club_coaches").select("profile_id, created_at").eq("club_id", t.id).order("created_at"),
      admin.from("elite_team_drills").select("id").eq("team_id", t.id).eq("week_monday", week).is("removed_at", null),
    ]);
    const members = ((m as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id);
    const coachId = ((c as { profile_id: string }[] | null) ?? [])[0]?.profile_id ?? null;
    const coachName = coachId ? (await fullNamesOf(admin, [coachId])).get(coachId) ?? "" : "";
    const logs = members.length ? ((await entriesOf(admin, members, monday, sunday)) as unknown as { profile_id: string; trained_on: string; minutes: number; kind: string; proof?: Proof | null }[]) : [];
    const per = new Map<string, number>();
    for (const l of logs) {
      if (l.kind !== "training" || !countsOnBoards(l.proof ?? null) || l.trained_on < monday || l.trained_on > sunday) continue;
      per.set(l.profile_id, (per.get(l.profile_id) ?? 0) + Math.max(0, l.minutes));
    }
    const drillIds = drills.error ? [] : ((drills.data as { id: string }[] | null) ?? []).map((r) => r.id);
    const doneBy = new Map<string, number>();
    if (drillIds.length && members.length) {
      const { data: done } = await admin.from("elite_team_drill_done").select("profile_id").in("team_drill_id", drillIds);
      for (const r of (done as { profile_id: string }[] | null) ?? []) doneBy.set(r.profile_id, (doneBy.get(r.profile_id) ?? 0) + 1);
    }
    let minutes = 0;
    for (const id of members) minutes += per.get(id) ?? 0;
    out.push({
      id: t.id,
      name: t.name,
      coach: coachId ? firstNameOf(coachName) || null : null,
      players: members.length,
      trained: members.filter((id) => (per.get(id) ?? 0) > 0).length,
      drillsSet: drillIds.length,
      drillsDone: [...doneBy.values()].reduce((s, n) => s + n, 0),
      allDrills: drillIds.length ? members.filter((id) => (doneBy.get(id) ?? 0) >= drillIds.length).length : 0,
      minutes,
    });
  }
  return out;
}

// The money line's facts: Club Price families who paid this month (New
// York calendar month) and what the club earned (099 rows of its code).
async function clubPriceMonth(admin: Admin, code: string | null, today: string): Promise<{ families: number; cents: number }> {
  if (!code) return { families: 0, cents: 0 };
  const since = `${today.slice(0, 7)}-01T00:00:00Z`;
  const { data, error } = await admin.from("elite_affiliate_payments").select("profile_id, commission_cents").eq("code", code).gte("paid_at", since);
  if (error) return { families: 0, cents: 0 };
  const rows = (data as { profile_id: string; commission_cents: number }[] | null) ?? [];
  return { families: new Set(rows.map((r) => r.profile_id)).size, cents: rows.reduce((s, r) => s + Math.max(0, r.commission_cents), 0) };
}

export async function orgDashboardFor(admin: Admin, org: OrgRow, teams: readonly Team[], director: boolean, today: string): Promise<AppOrgDashboard> {
  const planRow = await orgPlanOf(admin, org.id);
  const facts = await teamFactsOf(admin, teams, today);
  const awards = [];
  for (const t of teams) awards.push({ teamId: t.id, team: t.name, awards: await teamAwardsFor(admin, t.id, today).catch(() => []) });
  const money = director ? await clubPriceMonth(admin, org.verified_at ? org.affiliate_code : null, today) : { families: 0, cents: 0 };
  return orgDashboardOf({
    name: org.name,
    director,
    plan: planOn(planRow),
    verified: Boolean(org.verified_at),
    renewsAt: planRow?.plan_renews_at ?? null,
    teams: facts,
    awards,
    families: money.families,
    earnedCents: money.cents,
    upgradeUrl: `${APP_URL.replace(/\/+$/, "")}/clubs?org=${org.id}`,
  });
}
