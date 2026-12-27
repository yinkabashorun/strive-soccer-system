// The reads of migration 103 that the club code (tracker-server.ts) needs
// before it decides anything: which of some clubs are teams. Kept apart,
// with no import of the club code, so tracker-server.ts can call it without
// the two files importing each other.
//
// FAIL CLOSED: before 103 is applied the columns are not there. Every read
// here then answers "available: false, no teams", which is exactly how the
// clubs worked before (every club a crew, 3 a player). An error reads the
// same way: an error never makes a club a team.
import type { createServiceClient } from "./supabase/server";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// Postgres "column or relation does not exist" (42703, 42P01) and
// PostgREST's schema cache misses (PGRST204, PGRST205, PGRST200).
export function missingOfficial(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    ["42703", "42P01", "PGRST204", "PGRST205", "PGRST200"].includes(error.code ?? "") ||
    /elite_orgs|elite_team_messages|club_type|org_id|age_group/i.test(error.message ?? "")
  );
}

export type TeamFacts = { orgId: string; ageGroup: string | null };
export type TeamInfo = { available: boolean; byId: Map<string, TeamFacts> };

// Which of these clubs are teams, with their organization.
export async function teamInfoOf(admin: Admin, clubIds: readonly string[]): Promise<TeamInfo> {
  const ids = [...new Set(clubIds.filter(Boolean))];
  const byId = new Map<string, TeamFacts>();
  // one read whatever the list, so a server with 103 applied can say so
  const q = admin.from("elite_tracker_clubs").select("id, club_type, org_id, age_group");
  const { data, error } = ids.length ? await q.in("id", ids) : await q.limit(1);
  if (error) return { available: false, byId };
  if (!ids.length) return { available: true, byId };
  for (const r of (data as { id: string; club_type: string; org_id: string | null; age_group: string | null }[] | null) ?? []) {
    if (r.club_type === "team" && r.org_id) byId.set(r.id, { orgId: r.org_id, ageGroup: r.age_group ?? null });
  }
  return { available: true, byId };
}

export type OrgRow = {
  id: string;
  name: string;
  code: string;
  director_profile_id: string | null;
  crest_path: string | null;
  verified_at: string | null;
  affiliate_code: string | null;
  created_at: string;
  archived_at: string | null;
};
export const ORG_COLUMNS = "id, name, code, director_profile_id, crest_path, verified_at, affiliate_code, created_at, archived_at";

export async function orgById(admin: Admin, id: string): Promise<OrgRow | null> {
  const { data, error } = await admin.from("elite_orgs").select(ORG_COLUMNS).eq("id", id).maybeSingle();
  return error ? null : ((data as OrgRow | null) ?? null);
}

export async function orgByCode(admin: Admin, code: string): Promise<OrgRow | null> {
  const { data, error } = await admin.from("elite_orgs").select(ORG_COLUMNS).eq("code", code).maybeSingle();
  return error ? null : ((data as OrgRow | null) ?? null);
}

// The organization whose partner code this is (the discount's words say
// the club's name, never "code"). null: none, or 103 not applied.
export async function orgOfAffiliateCode(admin: Admin, code: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await admin.from("elite_orgs").select("id, name, verified_at").eq("affiliate_code", code).maybeSingle();
  if (error || !data) return null;
  const r = data as { id: string; name: string; verified_at: string | null };
  return { id: r.id, name: r.name };
}

// THE CLUB PASS (118, lib/elite/club-offer.ts): the organization's plan, or
// null when it has none or 118 is not applied (fail closed: no plan).
export type OrgPlan = { plan: string | null; plan_status: string | null; plan_renews_at: string | null; stripe_customer_id: string | null; stripe_subscription_id: string | null };
export async function orgPlanOf(admin: Admin, orgId: string): Promise<OrgPlan | null> {
  const { data, error } = await admin
    .from("elite_orgs")
    .select("plan, plan_status, plan_renews_at, stripe_customer_id, stripe_subscription_id")
    .eq("id", orgId)
    .maybeSingle();
  if (error) return null;
  return (data as OrgPlan | null) ?? null;
}
