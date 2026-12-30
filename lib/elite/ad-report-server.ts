// Reads for /coach/ads. Called only after the page has checked the viewer
// is a coach. A first payment the webhook missed is asked of Stripe itself.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { isStripeConfigured, stripe } from "@/lib/stripe";
import { nyDayOf, nyToday } from "./time";
import { PRO_PLAN } from "./pro";
import { getMetaAds, type MetaAds } from "./meta-insights";
import { visitPaid } from "./ad-visit-server";
import { buildAdReport, finishedDayOne, trialOver, type AdReport, type VisitRow } from "./ad-report";

const DAY = 86_400_000;
const STRIPE_CHECKS = 25; // a page load asks Stripe about this many at most
const COLS = "id, created_at, source, campaign, ad_name, ad_id, profile_id, signup_at, account_at, checkout_at, trial_at, paid_at, paid_cents";

export async function getAdReport(
  days: number
): Promise<{ ready: false } | { ready: true; report: AdReport; meta: MetaAds["state"] }> {
  const admin = createServiceClient();
  if (!admin) return { ready: false };
  const now = Date.now();
  // whole New York days, so our visits and Meta's spend cover the same ones
  const since = nyDayOf(new Date(now - (days - 1) * DAY));
  const probe = await admin.from("elite_ad_visits").select("id").limit(1);
  if (probe.error) return { ready: false };

  const [all, meta] = await Promise.all([
    everyRow<VisitRow>((from, to) =>
      admin.from("elite_ad_visits").select(COLS).gte("created_at", new Date(now - (days + 1) * DAY).toISOString()).order("id").range(from, to)
    ),
    getMetaAds(since, nyToday()),
  ]);
  const visits = all.filter((v) => nyDayOf(new Date(v.created_at)) >= since);
  await catchUpPayments(visits, now);

  const trials = visits.filter((v) => v.trial_at && v.profile_id);
  const ids = trials.map((v) => v.profile_id!);
  const dayOne = new Map<string, boolean>();
  const monthTwo = new Map<string, boolean>();
  for (let i = 0; i < ids.length; i += 100) {
    const some = ids.slice(i, i + 100);
    const [{ data: players }, { data: subs }] = await Promise.all([
      admin.from("elite_players").select("id, profile_id").in("profile_id", some),
      admin.from("elite_subscriptions").select("profile_id, status").eq("plan", PRO_PLAN).in("profile_id", some),
    ]);
    const playerOf = new Map(((players as { id: string; profile_id: string }[] | null) ?? []).map((p) => [p.profile_id, p.id]));
    type Hw = Parameters<typeof finishedDayOne>[0][number] & { player_id: string };
    const rows = playerOf.size
      ? await everyRow<Hw>((from, to) =>
          admin
            .from("elite_homework")
            .select("player_id, week, session, is_extra, completed, completed_at")
            .in("player_id", [...playerOf.values()])
            .order("id")
            .range(from, to)
        )
      : [];
    const paying = new Set(((subs as { profile_id: string; status: string }[] | null) ?? []).filter((s) => s.status === "active").map((s) => s.profile_id));
    for (const v of trials.slice(i, i + 100)) {
      const pid = playerOf.get(v.profile_id!);
      const done = finishedDayOne(rows.filter((r) => r.player_id === pid), v.trial_at!, now);
      if (done !== null) dayOne.set(v.profile_id!, done);
      if (v.paid_at && now - new Date(v.paid_at).getTime() >= 32 * DAY) monthTwo.set(v.profile_id!, paying.has(v.profile_id!));
    }
  }
  return {
    ready: true,
    meta: meta.state,
    report: buildAdReport({ visits, meta: meta.state === "on" ? meta.ads : null, now, dayOne, monthTwo }),
  };
}

// Trials that are over with no payment on file: Stripe is asked, and a
// payment found is written down (and onto the rows in hand).
async function catchUpPayments(visits: VisitRow[], now: number): Promise<void> {
  if (!isStripeConfigured()) return;
  const admin = createServiceClient();
  if (!admin) return;
  const due = visits
    .filter((v) => v.profile_id && !v.paid_at && trialOver(v, now))
    .sort((a, b) => (a.trial_at! < b.trial_at! ? 1 : -1))
    .slice(0, STRIPE_CHECKS);
  if (due.length === 0) return;
  const { data } = await admin
    .from("elite_subscriptions")
    .select("profile_id, stripe_subscription_id")
    .eq("plan", PRO_PLAN)
    .in("profile_id", due.map((v) => v.profile_id!));
  const subs = (data as { profile_id: string; stripe_subscription_id: string | null }[] | null) ?? [];
  await Promise.all(
    due.map(async (v) => {
      const sub = subs.find((s) => s.profile_id === v.profile_id && s.stripe_subscription_id)?.stripe_subscription_id;
      if (!sub) return;
      try {
        const list = await stripe().invoices.list({ subscription: sub, status: "paid", limit: 20 });
        const first = list.data.filter((i) => i.amount_paid > 0).sort((a, b) => a.created - b.created)[0];
        if (!first) return;
        const paidAt = first.status_transitions?.paid_at ?? first.created;
        await visitPaid({ plan: PRO_PLAN, profileId: v.profile_id!, amountPaid: first.amount_paid, paidAt });
        v.paid_at = new Date(paidAt * 1000).toISOString();
        v.paid_cents = first.amount_paid;
      } catch {
        // asked again on the next load
      }
    })
  );
}
