// THE CLUB PASS on the server (Dec 27 2026; the rules and words are
// lib/elite/club-offer.ts, the columns migration 118).
//
//   openClubPassCheckout   the director pays by card for a plan, prices
//                          written inline (the way Strive Elite does it)
//   syncClubPass           the Stripe webhook: the plan, its status and the
//                          next payment on the organization; a paid plan
//                          verifies the club (club-offer.ts: "paying
//                          verifies the club")
//   syncClubCoverage       every player on a paid club's teams gets Strive
//                          Pro (never the Sunday call, tiers.ts liveCallOn);
//                          the hourly job, and at once after a payment
//   clubPassPortal         "Manage plan": Stripe's own billing page
//
// FAIL CLOSED. Before 118 is applied every plan reads as "none": no club is
// paid, nobody is covered, and a checkout is refused.
import type Stripe from "stripe";
import { createServiceClient } from "./supabase/server";
import { isStripeConfigured, stripe } from "@/lib/stripe";
import type { Viewer } from "./session";
import { APP_URL } from "./app-url";
import { createProMember } from "./pro-server";
import { PRO_CURRENCY } from "./pro";
import { getTracker } from "./tracker-server";
import { ageOf } from "./free-upgrade-server";
import { nyToday } from "./time";
import { verifyOrgRow } from "./official-teams-server";
import { orgById, orgPlanOf, type OrgRow } from "./official-teams-db";
import { CLUB_PASS_PLAN, CLUB_PLAN_FACTS, cleanPlan, orgRoleOf, planFits, planOn, type ClubPlan } from "./club-offer";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

export { orgPlanOf, type OrgPlan } from "./official-teams-db";

export async function livePlanOf(admin: Admin, orgId: string): Promise<ClubPlan | null> {
  return planOn(await orgPlanOf(admin, orgId));
}

async function liveTeamIds(admin: Admin, orgId: string): Promise<string[]> {
  const { data, error } = await admin
    .from("elite_tracker_clubs")
    .select("id")
    .eq("org_id", orgId)
    .eq("club_type", "team")
    .is("archived_at", null);
  return error ? [] : ((data as { id: string }[] | null) ?? []).map((r) => r.id);
}

// ---- The checkout ---------------------------------------------------------

export type ClubCheckout = { ok: true; url: string } | { ok: false; status: number; error: string };
const TRY_AGAIN = "We couldn't open the checkout. Please try again in a minute.";

// For the organization's own director, signed in: never from a request
// body's say-so. A plan smaller than the teams the club has is refused.
export async function openClubPassCheckout(viewer: Viewer, orgId: string, rawPlan: unknown, from: "site" | "app" = "site"): Promise<ClubCheckout> {
  const plan = cleanPlan(rawPlan);
  if (!plan) return { ok: false, status: 400, error: "Pick a plan." };
  if (!isStripeConfigured()) return { ok: false, status: 503, error: "Payments are not switched on yet." };
  const admin = createServiceClient();
  if (!admin || viewer.demo) return { ok: false, status: 503, error: TRY_AGAIN };
  const org = await orgById(admin, orgId);
  if (!org || org.archived_at) return { ok: false, status: 404, error: "That club is not there any more." };
  if (org.director_profile_id !== viewer.profile.id) return { ok: false, status: 403, error: "Only the club's director can choose the plan." };
  const current = await orgPlanOf(admin, org.id);
  if (current === null) return { ok: false, status: 503, error: "Club plans are not switched on yet." };
  if (planOn(current)) return { ok: false, status: 409, error: "Your club already has a plan. Use Manage plan to change it." };
  const teams = (await liveTeamIds(admin, org.id)).length;
  if (!planFits(plan, teams)) return { ok: false, status: 409, error: `Your club has ${teams} teams. Pick a plan that holds them.` };
  const facts = CLUB_PLAN_FACTS[plan];
  const meta = { plan: CLUB_PASS_PLAN, club_plan: plan, org_id: org.id, profile_id: viewer.profile.id };
  const back = `${APP_URL.replace(/\/+$/, "")}/clubs?org=${org.id}`;
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      client_reference_id: org.id,
      customer_email: current.stripe_customer_id ? undefined : viewer.profile.email,
      ...(current.stripe_customer_id ? { customer: current.stripe_customer_id } : {}),
      metadata: meta,
      subscription_data: { metadata: meta },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: PRO_CURRENCY,
            unit_amount: facts.cents,
            recurring: { interval: "month" },
            product_data: { name: `Strive Club Pass: ${facts.name}` },
          },
        },
      ],
      // the season deal and a founding club's price are Stripe codes Coach
      // Yinka hands out (club-offer.ts CLUB_OFFER_WORDS.season, .founding)
      allow_promotion_codes: true,
      success_url: `${back}&paid=1${from === "app" ? "&from=app" : ""}`,
      cancel_url: back,
    });
    if (!session.url) throw new Error("no_url");
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, status: 502, error: TRY_AGAIN };
  }
}

// "Manage plan": Stripe's own page to change the card, see invoices or
// cancel. The director only.
export async function clubPassPortal(viewer: Viewer, orgId: string): Promise<ClubCheckout> {
  if (!isStripeConfigured()) return { ok: false, status: 503, error: "Payments are not switched on yet." };
  const admin = createServiceClient();
  if (!admin || viewer.demo) return { ok: false, status: 503, error: TRY_AGAIN };
  const org = await orgById(admin, orgId);
  if (!org || org.director_profile_id !== viewer.profile.id) return { ok: false, status: 403, error: "Only the club's director can manage the plan." };
  const plan = await orgPlanOf(admin, org.id);
  if (!plan?.stripe_customer_id) return { ok: false, status: 409, error: "Your club has no plan yet." };
  try {
    const s = await stripe().billingPortal.sessions.create({ customer: plan.stripe_customer_id, return_url: `${APP_URL.replace(/\/+$/, "")}/clubs?org=${org.id}` });
    return { ok: true, url: s.url };
  } catch {
    return { ok: false, status: 502, error: TRY_AGAIN };
  }
}

// ---- The webhook ----------------------------------------------------------

function periodEnd(sub: Stripe.Subscription): string | null {
  const end = (sub as unknown as { current_period_end?: number }).current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
  return end ? new Date(end * 1000).toISOString() : null;
}

// A finished checkout: the subscription it made is read and written on the
// organization. Only a session that is ours (plan "club_pass") and paid.
export async function activateClubPass(session: Stripe.Checkout.Session): Promise<"done" | "skipped" | "failed"> {
  if (session.metadata?.plan !== CLUB_PASS_PLAN) return "skipped";
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subId) return "skipped";
  try {
    const sub = await stripe().subscriptions.retrieve(subId);
    return await syncClubPass(sub);
  } catch {
    return "failed";
  }
}

// Every change to a Club Pass subscription (created, updated, deleted):
// the plan, its status, the next payment. A plan that is on verifies the
// club and puts every player on its teams on Strive Elite at once; one that
// ended takes them off (syncClubCoverage).
export async function syncClubPass(sub: Stripe.Subscription, deleted = false): Promise<"done" | "skipped" | "failed"> {
  const meta = (sub.metadata ?? {}) as Record<string, string>;
  if (meta.plan !== CLUB_PASS_PLAN) return "skipped";
  const plan = cleanPlan(meta.club_plan);
  const orgId = meta.org_id;
  if (!plan || !orgId) return "skipped";
  const admin = createServiceClient();
  if (!admin) return "failed";
  const org = await orgById(admin, orgId);
  if (!org) return "skipped";
  const status = deleted ? "canceled" : sub.status;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;
  const { error } = await admin
    .from("elite_orgs")
    .update({
      plan,
      plan_status: status,
      plan_renews_at: deleted ? null : periodEnd(sub),
      stripe_customer_id: customer,
      stripe_subscription_id: sub.id,
      ...(status === "active" || status === "trialing" ? { plan_started_at: new Date(sub.start_date * 1000).toISOString() } : {}),
    })
    .eq("id", org.id);
  if (error) return "failed";
  if (planOn({ plan, plan_status: status })) await verifyOrgRow(admin, org as OrgRow, null).catch(() => null);
  await syncClubCoverage(org.id).catch(() => null);
  return "done";
}

// ---- Who is covered -------------------------------------------------------

type CoverRow = { id: string; profile_id: string; tier: string | null; subscription_status: string | null; lifetime_access?: boolean | null; club_covered_org?: string | null };
const COVER_COLUMNS = "id, profile_id, tier, subscription_status, lifetime_access, club_covered_org";

// The one rule for a single member row (pure, tests/club-pass.test.ts):
//   "cover"     switch on, covered by this club
//   "keep"      leave it: they pay by card, run an earned month, have
//               lifetime access, or another membership
//   "uncover"   the club no longer covers them: back to free
export type CoverMove = "cover" | "keep" | "uncover";
export function coverMove(row: Pick<CoverRow, "tier" | "subscription_status" | "lifetime_access" | "club_covered_org"> | null, onPaidTeam: boolean, orgId: string, otherPaid: { card: boolean }): CoverMove {
  if (onPaidTeam) {
    if (!row) return "cover";
    if (row.tier !== "pro") return "keep"; // a coaching membership has all of it already
    if (row.club_covered_org === orgId) return row.subscription_status === "active" ? "keep" : "cover";
    if (row.subscription_status === "active" || row.subscription_status === "trialing") return "keep"; // their own card or month
    return "cover";
  }
  // off the club's teams, or the club stopped paying: the flag goes; a
  // card of their own or lifetime access keeps them on (syncClubCoverage)
  void otherPaid;
  return row?.club_covered_org === orgId ? "uncover" : "keep";
}

// Bring every paid club's coverage up to date, or one club's. Members of a
// paid club's teams are switched on as Strive Elite (their own member row,
// made if they have none, exactly as a paid start makes it); members it
// covered who are no longer on its teams, or whose club stopped paying,
// go back to free unless they pay by card themselves.
export async function syncClubCoverage(onlyOrg?: string): Promise<{ covered: number; uncovered: number }> {
  const admin = createServiceClient();
  if (!admin) return { covered: 0, uncovered: 0 };
  let covered = 0;
  let uncovered = 0;
  // the organizations to look at: every one with a plan, or the one asked
  const q = admin.from("elite_orgs").select("id, plan, plan_status").not("plan", "is", null);
  const { data: orgs, error } = onlyOrg ? await q.eq("id", onlyOrg) : await q;
  if (error) return { covered, uncovered }; // 118 not applied
  for (const o of (orgs as { id: string; plan: string | null; plan_status: string | null }[] | null) ?? []) {
    const on = Boolean(planOn(o));
    const teamIds = on ? await liveTeamIds(admin, o.id) : [];
    const members = new Set<string>();
    if (teamIds.length) {
      const { data } = await admin.from("elite_tracker_club_members").select("profile_id").in("club_id", teamIds);
      for (const r of (data as { profile_id: string }[] | null) ?? []) members.add(r.profile_id);
    }
    // the rows this club covers now, and the rows of its team players
    const { data: was } = await admin.from("elite_players").select(COVER_COLUMNS).eq("club_covered_org", o.id);
    const rows = new Map<string, CoverRow>();
    for (const r of (was as CoverRow[] | null) ?? []) rows.set(r.profile_id, r);
    if (members.size) {
      const { data: theirs } = await admin.from("elite_players").select(COVER_COLUMNS).in("profile_id", [...members]);
      for (const r of (theirs as CoverRow[] | null) ?? []) rows.set(r.profile_id, r);
    }
    const everyone = new Set<string>([...members, ...rows.keys()]);
    for (const profileId of everyone) {
      const row = rows.get(profileId) ?? null;
      const card = row ? await paysByCard(admin, profileId) : false;
      const move = coverMove(row, members.has(profileId), o.id, { card });
      if (move === "cover") {
        if (await coverOne(admin, profileId, row, o.id)) covered++;
      } else if (move === "uncover" && row) {
        const keepOn = card || row.lifetime_access === true;
        const { error: e } = await admin
          .from("elite_players")
          .update({ club_covered_org: null, ...(keepOn ? {} : { subscription_status: "none" }) })
          .eq("id", row.id)
          .eq("club_covered_org", o.id);
        if (!e) uncovered++;
      }
    }
  }
  return { covered, uncovered };
}

async function paysByCard(admin: Admin, profileId: string): Promise<boolean> {
  const { data } = await admin.from("elite_subscriptions").select("id").eq("profile_id", profileId).in("status", ["active", "trialing", "past_due"]).limit(1);
  return Boolean(data?.length);
}

async function coverOne(admin: Admin, profileId: string, row: CoverRow | null, orgId: string): Promise<boolean> {
  let id = row?.id ?? null;
  if (!id) {
    const tracker = await getTracker(profileId);
    if (!tracker || tracker.kid) return false;
    const { data: p } = await admin.from("elite_profiles").select("full_name, email").eq("id", profileId).maybeSingle();
    const prof = p as { full_name: string; email: string } | null;
    if (!prof) return false;
    const made = await createProMember(admin, {
      profileId,
      fullName: prof.full_name,
      age: ageOf(tracker, nyToday()) ?? 0,
      email: prof.email,
      phone: tracker.phone ?? "",
    });
    if (!made) return false;
    const { data: again } = await admin.from("elite_players").select("id").eq("profile_id", profileId).maybeSingle();
    id = (again as { id: string } | null)?.id ?? null;
    if (!id) return false;
  }
  const { error } = await admin.from("elite_players").update({ subscription_status: "active", club_covered_org: orgId }).eq("id", id);
  return !error;
}

// ---- The tab --------------------------------------------------------------

// Is this account in an organization? (club-offer.ts orgRoleOf) Fails
// closed: an error is "no", so the organization side stays hidden.
export async function orgRoleFor(profileId: string): Promise<"staff" | "player" | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const [directs, coaches, member] = await Promise.all([
    admin.from("elite_orgs").select("id", { count: "exact", head: true }).eq("director_profile_id", profileId).is("archived_at", null),
    admin.from("elite_club_coaches").select("club_id").eq("profile_id", profileId),
    admin.from("elite_tracker_club_members").select("club_id").eq("profile_id", profileId),
  ]);
  if (directs.error) return null;
  const coached = ((coaches.data as { club_id: string }[] | null) ?? []).map((r) => r.club_id);
  const mine = ((member.data as { club_id: string }[] | null) ?? []).map((r) => r.club_id);
  const ids = [...new Set([...coached, ...mine])];
  let teams = new Set<string>();
  if (ids.length) {
    const { data } = await admin.from("elite_tracker_clubs").select("id").in("id", ids).eq("club_type", "team").is("archived_at", null);
    teams = new Set(((data as { id: string }[] | null) ?? []).map((r) => r.id));
  }
  return orgRoleOf({ directs: directs.count ?? 0, coaches: coached.filter((id) => teams.has(id)).length, onTeam: mine.some((id) => teams.has(id)) });
}

// ---- The /clubs page -------------------------------------------------------

export type DirectedForPage = { id: string; name: string; teams: number; plan: ClubPlan | null; renewsAt: string | null; verified: boolean };

// The organizations this account directs, with their plan and team count.
export async function directedOrgsFor(viewer: Viewer): Promise<DirectedForPage[]> {
  if (viewer.demo || viewer.role !== "player") return [];
  const admin = createServiceClient();
  if (!admin) return [];
  const { data, error } = await admin
    .from("elite_orgs")
    .select("id, name, verified_at")
    .eq("director_profile_id", viewer.profile.id)
    .is("archived_at", null)
    .order("created_at");
  if (error) return [];
  const out: DirectedForPage[] = [];
  for (const o of (data as { id: string; name: string; verified_at: string | null }[] | null) ?? []) {
    const plan = await orgPlanOf(admin, o.id);
    out.push({ id: o.id, name: o.name, teams: (await liveTeamIds(admin, o.id)).length, plan: planOn(plan), renewsAt: plan?.plan_renews_at ?? null, verified: Boolean(o.verified_at) });
  }
  return out;
}
