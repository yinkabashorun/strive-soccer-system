// THE 3 FREE DAYS, on the server (Coach Yinka, Dec 12 2026: "move the quiz
// to before a free trial and give them 3 days free", card up front, with
// "one reminder the day before it charges"). The trial itself is Stripe's
// (lib/elite/pro.ts TRIAL_DAYS, proCheckoutParams): this file is only the
// reminder, from the hourly job.
//
// A trial's row (elite_subscriptions, written "trialing" with the day the
// free days end by activateProCheckout) is reminded once, when the end is
// 18 to 30 hours away, by day: nothing between 9:30 PM and 7:00 AM New York
// (the 12 hour window always holds daytime runs). Stripe is asked first, so
// a trial the player already cancelled, or one that already turned into a
// paid month, hears nothing. The bell row's key (the subscription) is the
// claim: a second run, a retry or two instances send nothing.
import { createServiceClient } from "./supabase/server";
import { isStripeConfigured, stripe } from "@/lib/stripe";
import { PRO_PLAN, TRIAL_DAYS } from "./pro";
import { trialEndNotice } from "./notices";
import { notifyPlayer } from "./notify";
import { isQuietTime, nyClock } from "./free-notices";

export const TRIAL_REMIND_FROM_HOURS = 18;
export const TRIAL_REMIND_TO_HOURS = 30;

// Whether a trial ending at `endIso` is due its reminder at `at`. Pure.
export function trialReminderDue(endIso: string | null, at: Date): boolean {
  if (!endIso) return false;
  const end = Date.parse(endIso);
  if (!Number.isFinite(end)) return false;
  const hours = (end - at.getTime()) / 3_600_000;
  return hours >= TRIAL_REMIND_FROM_HOURS && hours <= TRIAL_REMIND_TO_HOURS;
}

export async function remindTrialEnds(at: Date = new Date()): Promise<{ sent: number }> {
  const admin = createServiceClient();
  if (!admin || !isStripeConfigured()) return { sent: 0 };
  if (isQuietTime(nyClock(at))) return { sent: 0 };
  const from = new Date(at.getTime() + TRIAL_REMIND_FROM_HOURS * 3_600_000).toISOString();
  const to = new Date(at.getTime() + TRIAL_REMIND_TO_HOURS * 3_600_000).toISOString();
  const { data, error } = await admin
    .from("elite_subscriptions")
    .select("profile_id, stripe_subscription_id, current_period_end")
    .eq("plan", PRO_PLAN)
    .eq("status", "trialing")
    .gte("current_period_end", from)
    .lte("current_period_end", to)
    .limit(200);
  if (error) return { sent: 0 };
  let sent = 0;
  for (const row of (data as { profile_id: string | null; stripe_subscription_id: string | null; current_period_end: string | null }[] | null) ?? []) {
    if (!row.profile_id || !row.stripe_subscription_id) continue;
    if (!trialReminderDue(row.current_period_end, at)) continue;
    try {
      const sub = await stripe().subscriptions.retrieve(row.stripe_subscription_id);
      // cancelled during the free days, or already paid: nothing to say
      if (sub.status !== "trialing" || sub.cancel_at_period_end || sub.cancel_at) continue;
    } catch {
      continue; // asked again next hour
    }
    const { data: player } = await admin.from("elite_players").select("id").eq("profile_id", row.profile_id).maybeSingle();
    const playerId = (player as { id?: string } | null)?.id;
    if (!playerId) continue;
    const res = await notifyPlayer(playerId, trialEndNotice({ subscriptionId: row.stripe_subscription_id, days: TRIAL_DAYS })).catch(() => null);
    if (res && res.bell !== "already" && res.bell !== "failed") sent++;
  }
  return { sent };
}
