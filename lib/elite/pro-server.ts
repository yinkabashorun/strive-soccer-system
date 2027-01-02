// Strive Elite (074) on the server: the offer behind a member, and the
// membership's Stripe subscription. The rules themselves are pure, in
// lib/elite/tiers.ts and lib/elite/pro.ts.
import type Stripe from "stripe";
import { createServiceClient } from "./supabase/server";
import { isStripeConfigured, stripe } from "@/lib/stripe";
import { featureOn, isPro, tierOf, type Feature } from "./tiers";
import {
  NEXT_MONTH_FREE_NOTE,
  PRO_CURRENCY,
  PRO_MONTHLY_CENTS,
  PAYMENTS_OFF_MESSAGE,
  PRO_ALREADY_ACTIVE_MESSAGE,
  PRO_PLAN,
  TRIAL_DAYS,
  proAccessFor,
  proActivation,
  proCheckoutParams,
} from "./pro";
import { visitStep } from "./ad-visit-server";
import { APP_URL } from "./app-url";
import { textCoaches } from "./coach-alerts";
import { paymentMayMove } from "./lifetime";
import { normalizePhone } from "./sms";
import { affiliateCustomerFor, checkoutCodeFor, ensureAffiliateCoupon, ensureClubCoupon, isClubCode, matchSubscriptionToCode } from "./affiliate-server";
import { CLUB_PRICE_CENTS } from "./club-offer";
import { discountedCents } from "./affiliate";
import type { MembershipTier } from "./types";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// ---- The member row -----------------------------------------------------

// The member row every Strive Elite account starts with, whichever way it
// was started (the website's sign-up, or a free account tapping Start in
// the app): tier "pro", attributed to the head coach like every week the
// plan builder makes, and NEVER switched on here. Paying is what switches
// it on (activateProCheckout).
export async function createProMember(
  admin: Admin,
  input: { profileId: string; fullName: string; age: number; email: string; phone: string; weaknesses?: string[] }
): Promise<boolean> {
  const { data: coach } = await admin
    .from("elite_profiles")
    .select("id")
    .in("role", ["coach", "admin"])
    .order("role")
    .limit(1)
    .maybeSingle();
  const { error } = await admin.from("elite_players").insert({
    profile_id: input.profileId,
    coach_id: (coach?.id as string | undefined) ?? null,
    full_name: input.fullName,
    age: input.age,
    parent_email: input.email,
    parent_phone: normalizePhone(input.phone) ?? (input.phone || null),
    ...(input.weaknesses?.length ? { weaknesses: input.weaknesses } : {}),
    tier: "pro",
    // Never "active" here: the paid checkout switches it on (webhook).
    subscription_status: "none",
    current_week: 1,
    today_focus: "Welcome to Strive Elite. Answer the quiz and your first week is built around you.",
  });
  return !error;
}

// What a player picked to work on, onto the row they already have (they
// opened the checkout before and came back). Only until their membership is
// on and their quiz is done: after that the quiz and the coach own it.
export async function keepPicks(admin: Admin, playerId: string, weaknesses: string[]): Promise<void> {
  if (!weaknesses.length) return;
  await admin.from("elite_players").update({ weaknesses }).eq("id", playerId).eq("subscription_status", "none").is("onboarded_at", null);
}

// ---- The checkout ---------------------------------------------------------

export type ProCheckout =
  | { ok: true; url: string; sessionId: string }
  | { ok: false; status: number; error: string; reason?: "payments_off" | "not_pro" | "active" };

// The Strive Elite card checkout for one account's own member row. Who it is
// for comes from the caller's session, never from a request body. The
// price is written inline (lib/elite/pro.ts), and where the member lands
// is our own address (APP_URL), never a request's Origin header.
export async function openProCheckout(input: {
  profileId: string;
  playerId: string;
  email: string;
  returnTo?: "site" | "app" | "parent";
  cancelPath?: string;
  // The account is on an EARNED month (lib/elite/squad-pass.ts), which is
  // "trialing" with no card behind it: a card may be started over it, and
  // paying turns the membership "active" with nothing lost in between.
  overEarnedMonth?: boolean;
  // ask for the 3-day trial (TRIAL_DAYS). Given only to an account that
  // never had a Strive Elite card subscription (proTrialEligible): asking is
  // not enough.
  trial?: boolean;
}): Promise<ProCheckout & { trial?: boolean }> {
  const off: ProCheckout = { ok: false, status: 503, error: PAYMENTS_OFF_MESSAGE, reason: "payments_off" };
  if (!isStripeConfigured()) return off;
  const admin = createServiceClient();
  if (!admin) return off;
  const { data: player } = await admin
    .from("elite_players")
    .select("id, tier, subscription_status")
    .eq("id", input.playerId)
    .maybeSingle();
  if (!player || !isPro(player.tier as string | null)) {
    return { ok: false, status: 403, error: "This account is not a Strive Elite account.", reason: "not_pro" };
  }
  const earnedOnly = player.subscription_status === "trialing" && input.overEarnedMonth === true;
  if ((player.subscription_status === "active" || player.subscription_status === "trialing") && !earnedOnly) {
    return { ok: false, status: 409, error: PRO_ALREADY_ACTIVE_MESSAGE, reason: "active" };
  }
  // the account's affiliate code: the checkout carries its 10% or does not
  // open (a player shown $44.10 is never charged $49)
  let affiliateCode: string | null;
  try {
    affiliateCode = await checkoutCodeFor(input.profileId);
  } catch {
    return { ok: false, status: 502, error: "We couldn't open the checkout. Please try again in a minute." };
  }
  // a verified club's code brings the month to the club price (Club
  // Price, club-offer.ts); any other code is the 10%
  const club = affiliateCode ? await isClubCode(affiliateCode) : false;
  const clubCoupon = club ? await ensureClubCoupon() : null;
  if (affiliateCode && (club ? !clubCoupon : !(await ensureAffiliateCoupon()))) {
    return { ok: false, status: 502, error: "We couldn't open the checkout. Please try again in a minute." };
  }
  // a trial that cannot be checked is not given: the checkout opens at the price
  const trial = input.trial === true ? await proTrialEligible(input.profileId).catch(() => false) : false;
  try {
    const known = await stripeCustomerFor(input.profileId);
    // with a code, the Stripe customer carries fp_uid so FirstPromoter can
    // credit the affiliate whoever's email pays
    const customerId = affiliateCode
      ? await affiliateCustomerFor({ profileId: input.profileId, email: input.email, code: affiliateCode, customerId: known })
      : known;
    const session = await stripe().checkout.sessions.create(
      proCheckoutParams({
        affiliateCode,
        clubCoupon,
        profileId: input.profileId,
        email: input.email,
        appUrl: APP_URL,
        customerId,
        returnTo: input.returnTo,
        cancelPath: input.cancelPath,
        trialDays: trial ? TRIAL_DAYS : null,
      })
    );
    if (!session.url) throw new Error("no_url");
    return { ok: true, url: session.url, sessionId: session.id, trial };
  } catch {
    return { ok: false, status: 502, error: "We couldn't open the checkout. Please try again in a minute." };
  }
}

// ONE TRIAL PER ACCOUNT: an account that ever had a Strive Elite card
// subscription (any status, the row every paid or trial checkout writes)
// starts at the price. Lifetime access has nothing to try. A read that
// fails gives no trial.
export async function proTrialEligible(profileId: string): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  const { data, error } = await admin
    .from("elite_subscriptions")
    .select("id")
    .eq("profile_id", profileId)
    .eq("plan", PRO_PLAN)
    .limit(1);
  if (error) return false;
  if ((data?.length ?? 0) > 0) return false;
  const life = await admin.from("elite_players").select("lifetime_access").eq("profile_id", profileId).maybeSingle();
  if (!life.error && (life.data as { lifetime_access?: boolean | null } | null)?.lifetime_access) return false;
  return true;
}

// A checkout that came back to a page with no sign-in (the sheet over the
// iPhone app): the session id in the address is only a pointer, and what
// Stripe says about that session decides. A paid Strive Elite checkout
// switches its own member on, exactly as the webhook would.
// The same, and whether the checkout started the free days (the website's
// thank-you page says so).
export async function confirmProSessionInfo(sessionId: string): Promise<{ paid: boolean; trial: boolean }> {
  if (!isStripeConfigured() || !/^cs_[A-Za-z0-9_]{8,200}$/.test(sessionId)) return { paid: false, trial: false };
  try {
    const s = await stripe().checkout.sessions.retrieve(sessionId);
    const paid = await activateProCheckout(s);
    return { paid, trial: Boolean((s.metadata as Record<string, string> | null)?.trial_days) };
  } catch {
    return { paid: false, trial: false };
  }
}

export async function confirmProSession(sessionId: string): Promise<boolean> {
  if (!isStripeConfigured() || !/^cs_[A-Za-z0-9_]{8,200}$/.test(sessionId)) return false;
  try {
    return await activateProCheckout(await stripe().checkout.sessions.retrieve(sessionId));
  } catch {
    return false;
  }
}

// ---- Switching a membership on and off ---------------------------------

// A paid Strive Elite checkout switches that member on. Called by the Stripe
// webhook AND by the page the member returns to (confirmProReturn), so
// whichever arrives first does it and the second changes nothing: one
// subscription row per checkout session (074's unique index), and the
// member row set to active. Only a member who really is on tier pro: a
// checkout can never switch on an Elite family or a profile with no row.
export async function activateProCheckout(s: Stripe.Checkout.Session): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  const hit = proActivation({
    mode: s.mode,
    payment_status: s.payment_status,
    client_reference_id: s.client_reference_id,
    metadata: (s.metadata ?? null) as Record<string, string> | null,
  });
  if (!hit) return false;
  const { data: player } = await admin
    .from("elite_players")
    .select("id, tier")
    .eq("profile_id", hit.profileId)
    .maybeSingle();
  if (!player || !isPro(player.tier as string | null)) return false;

  const customer = typeof s.customer === "string" ? s.customer : s.customer?.id ?? null;
  const subscription = typeof s.subscription === "string" ? s.subscription : s.subscription?.id ?? null;
  // A trial checkout (TRIAL_DAYS): the row says "trialing" and when the
  // free days end, which is when the hourly job sends the one reminder the
  // day before (remindTrialEnds). Read from Stripe; a read that fails
  // keeps the row "trialing" with no end, and the next subscription event
  // fills it in.
  // TWO CHECKOUTS, ONE PLAYER (Dec 26 2026 review): a player can open the
  // Train tab's checkout and send a parent the link, and both get paid. The
  // second card subscription is stopped at once so it never charges again,
  // and the coaches are told to refund its first payment by hand.
  if (subscription && (await stopDuplicate(hit.profileId, subscription, customer, s.id))) return true;
  const trialEnd = (s.metadata as Record<string, string> | null)?.trial_days ? await trialEndOf(subscription) : null;
  const isTrial = Boolean((s.metadata as Record<string, string> | null)?.trial_days);
  const { error } = await admin.from("elite_subscriptions").upsert(
    {
      profile_id: hit.profileId,
      stripe_customer_id: customer,
      stripe_subscription_id: subscription,
      stripe_checkout_session_id: s.id,
      status: isTrial ? "trialing" : "active",
      plan: PRO_PLAN,
      ...(trialEnd ? { current_period_end: trialEnd } : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_checkout_session_id" }
  );
  if (error) return false;
  // the ad that brought this account, once (123), best effort
  if (isTrial) await visitStep(hit.profileId, "trial_at").catch(() => undefined);
  const { error: upErr } = await admin
    .from("elite_players")
    .update({ subscription_status: "active" })
    .eq("id", player.id);
  // a code put on the account after this checkout opened: the 10% from the
  // next month, so the price the app shows is the price charged
  await matchSubscriptionToCode({
    profileId: hit.profileId,
    subscriptionId: subscription,
    customerId: customer,
    checkoutCode: (s.metadata as Record<string, string> | null)?.affiliate_code ?? null,
  }).catch(() => undefined);
  return !upErr;
}

// True when this account already had another running Strive Elite card
// subscription and this one was the duplicate (stopped now).
async function stopDuplicate(profileId: string, subscriptionId: string, customerId: string | null, sessionId: string): Promise<boolean> {
  const others = (await runningSubscriptionIds(profileId)).filter((id) => id !== subscriptionId);
  if (others.length === 0 || !isStripeConfigured()) return false;
  try {
    await stripe().subscriptions.cancel(subscriptionId);
  } catch {
    return false;
  }
  const admin = createServiceClient();
  if (admin) {
    await admin.from("elite_subscriptions").upsert(
      { profile_id: profileId, stripe_customer_id: customerId, stripe_subscription_id: subscriptionId, stripe_checkout_session_id: sessionId, status: "canceled", plan: PRO_PLAN, updated_at: new Date().toISOString() },
      { onConflict: "stripe_checkout_session_id" }
    ).then(() => undefined, () => undefined);
  }
  await textCoaches(
    `Strive Elite was paid twice for one account. The second subscription (${subscriptionId}) is cancelled. Refund its first payment in Stripe.`
  ).catch(() => 0);
  return true;
}

// When a subscription's free days end (ISO), or null.
async function trialEndOf(subscriptionId: string | null): Promise<string | null> {
  if (!subscriptionId || !isStripeConfigured()) return null;
  try {
    const sub = await stripe().subscriptions.retrieve(subscriptionId);
    return sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

// The member came back from Stripe's page (success_url carries the
// checkout session id). The webhook may not have landed yet, so the
// session is read from Stripe here and, when it is this member's own paid
// Pro checkout, the membership is switched on now: nobody is shown "Start
// Strive Elite" again a second after paying. The id in the address is only
// a pointer: what decides is what Stripe says about it.
export async function confirmProReturn(profileId: string, sessionId: string): Promise<boolean> {
  if (!isStripeConfigured() || !/^cs_[A-Za-z0-9_]{8,200}$/.test(sessionId)) return false;
  try {
    const s = await stripe().checkout.sessions.retrieve(sessionId);
    const hit = proActivation({
      mode: s.mode,
      payment_status: s.payment_status,
      client_reference_id: s.client_reference_id,
      metadata: (s.metadata ?? null) as Record<string, string> | null,
    });
    if (!hit || hit.profileId !== profileId) return false;
    return await activateProCheckout(s);
  } catch {
    return false;
  }
}

// A Pro subscription that changed: reflect it on the member row, but only
// for a member on tier pro (an Elite family's access stays the coach's
// switch) and only for a change that should move access (proAccessFor).
export async function syncProAccess(subscriptionId: string, status: string, deleted: boolean): Promise<void> {
  const access = proAccessFor(status, deleted);
  if (!access) return;
  const admin = createServiceClient();
  if (!admin) return;
  const { data: rows } = await admin
    .from("elite_subscriptions")
    .select("profile_id")
    .eq("stripe_subscription_id", subscriptionId)
    .limit(1);
  const profileId = (rows as { profile_id: string | null }[] | null)?.[0]?.profile_id ?? null;
  if (!profileId) return;
  // read with the lifetime column when the database has it (092); before
  // that nobody has lifetime access and the plain read answers
  const withLifetime = await admin.from("elite_players").select("id, tier, lifetime_access").eq("profile_id", profileId).maybeSingle();
  const { data: player } = withLifetime.error
    ? await admin.from("elite_players").select("id, tier").eq("profile_id", profileId).maybeSingle()
    : withLifetime;
  if (!player || !isPro(player.tier as string | null)) return;
  // a lifetime member is never switched off by a payment (lib/elite/lifetime.ts)
  if (!paymentMayMove(player as { lifetime_access?: boolean | null }, access)) return;
  await admin.from("elite_players").update({ subscription_status: access }).eq("id", player.id);
}

// The offer a member is on. Read with the service client so a server
// action can never be talked out of it by what the browser sends. The
// demo tour has no row and reads as it always has.
export async function memberTier(playerId: string): Promise<MembershipTier> {
  const admin = createServiceClient();
  if (!admin) return tierOf(null);
  const { data } = await admin.from("elite_players").select("tier").eq("id", playerId).maybeSingle();
  return tierOf((data as { tier?: string } | null)?.tier ?? null);
}

// Does this member's offer include the feature? The server side of every
// switch the screens make with featureOn (a stale page or a hand-made
// request is refused, not just hidden).
export async function memberHasFeature(playerId: string, feature: Feature): Promise<boolean> {
  return featureOn(await memberTier(playerId), feature);
}

// The Stripe customer already on file for this account, so a member who
// starts Pro again is not made into a second customer.
export async function stripeCustomerFor(profileId: string): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const { data } = await admin
    .from("elite_subscriptions")
    .select("stripe_customer_id, created_at")
    .eq("profile_id", profileId)
    .not("stripe_customer_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  return ((data as { stripe_customer_id: string | null }[] | null)?.[0]?.stripe_customer_id as string | undefined) ?? null;
}

// The account's subscriptions that are still running.
async function subscriptionEnded(id: string): Promise<boolean> {
  try {
    const sub = await stripe().subscriptions.retrieve(id);
    return sub.status === "canceled" || sub.status === "incomplete_expired";
  } catch {
    return false;
  }
}

async function runningSubscriptionIds(profileId: string): Promise<string[]> {
  const admin = createServiceClient();
  if (!admin) return [];
  const { data } = await admin
    .from("elite_subscriptions")
    .select("stripe_subscription_id, status")
    .eq("profile_id", profileId)
    .in("status", ["active", "trialing", "past_due"])
    .not("stripe_subscription_id", "is", null);
  const ids = ((data as { stripe_subscription_id: string | null }[] | null) ?? [])
    .map((r) => r.stripe_subscription_id)
    .filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}

// What one month of this subscription costs before any discount: the
// price it was opened at (the checkout writes it inline, so it never moves
// when PRO_MONTHLY_CENTS changes). The list price only when Stripe does not
// say.
type PricedSub = { items?: { data?: { price?: { unit_amount?: number | null } | null }[] } | null };
export function subscriptionStatedCents(sub: PricedSub): number | null {
  const cents = sub.items?.data?.[0]?.price?.unit_amount;
  return typeof cents === "number" && cents > 0 ? cents : null;
}
export function subscriptionMonthCents(sub: PricedSub): number {
  return subscriptionStatedCents(sub) ?? PRO_MONTHLY_CENTS;
}

// THE NEXT MONTH FREE (lib/elite/squad-pass.ts: a player who pays by card
// and brought three teammates who train). The month's price is put on the
// member's Stripe account as a credit, which Stripe takes off their next
// charge by itself: the next month costs nothing and the membership never
// stops. `key` is the earned month's own id, sent to Stripe as the
// idempotency key, so a retry or a second tap can never credit twice.
//   "credited"  done; `id` is Stripe's own record of the credit
//   "none"      no card subscription is running: the month is kept
//   "ending"    the subscription is set to stop: the month is kept, and
//               is started the usual way once the paid one has ended
//   "failed"    Stripe could not be reached or refused: nothing changed
export type NextMonthCredit = { result: "credited"; id: string } | { result: "none" | "ending" | "failed" };

export async function creditNextMonth(profileId: string, key: string): Promise<NextMonthCredit> {
  const ids = await runningSubscriptionIds(profileId);
  if (ids.length === 0) return { result: "none" };
  if (!isStripeConfigured()) return { result: "failed" };
  try {
    const sub = await stripe().subscriptions.retrieve(ids[0]);
    if (sub.status !== "active" && sub.status !== "trialing" && sub.status !== "past_due") return { result: "none" };
    if (sub.cancel_at_period_end || sub.cancel_at) return { result: "ending" };
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
    if (!customer) return { result: "failed" };
    // a negative amount is a credit: it comes off the next invoice. One
    // month at the price THIS subscription pays: its own price (a member
    // from before Dec 22 2026 pays $29, a new one $49), less 10% with a
    // code. Never the current list price, which would credit a $29 member
    // more than a month.
    const subMeta = (sub.metadata as Record<string, string> | null) ?? {};
    const withCode = subMeta.affiliate_code;
    const base = subscriptionMonthCents(sub);
    const month = subMeta.club === "1" ? CLUB_PRICE_CENTS : withCode ? discountedCents(base) : base;
    const credit = await stripe().customers.createBalanceTransaction(
      customer,
      { amount: -month, currency: PRO_CURRENCY, description: NEXT_MONTH_FREE_NOTE },
      { idempotencyKey: `strive-earned-month-${key}` }
    );
    return { result: "credited", id: credit.id };
  } catch {
    return { result: "failed" };
  }
}

// Does this account have a running Strive Elite subscription to cancel?
export async function hasRunningSubscription(profileId: string): Promise<boolean> {
  return (await runningSubscriptionIds(profileId)).length > 0;
}

// Stop the account's subscriptions. "period_end" (the member's own
// Cancel): no more charges, the membership runs to the end of the month
// already paid for, and Stripe's own update then switches access off.
// "now" (the account is being deleted): stopped at once, so nobody is
// charged for an account that no longer exists. Returns how many were
// stopped, and the date access ends when cancelled at period end.
export async function cancelSubscriptions(
  profileId: string,
  when: "period_end" | "now"
): Promise<{ ok: boolean; stopped: number; endsAt: string | null }> {
  const ids = await runningSubscriptionIds(profileId);
  if (ids.length === 0) return { ok: true, stopped: 0, endsAt: null };
  if (!isStripeConfigured()) return { ok: false, stopped: 0, endsAt: null };
  let stopped = 0;
  let endsAt: string | null = null;
  let ok = true;
  for (const id of ids) {
    try {
      if (when === "now") {
        await stripe().subscriptions.cancel(id);
      } else {
        const sub = await stripe().subscriptions.update(id, { cancel_at_period_end: true });
        const end =
          (sub as unknown as { current_period_end?: number }).current_period_end ??
          sub.items?.data?.[0]?.current_period_end ??
          null;
        if (end) endsAt = new Date(end * 1000).toISOString();
      }
      stopped++;
    } catch (e) {
      // already ended at Stripe (cancelled there, or gone): nothing to stop
      const code = (e as { code?: string } | null)?.code;
      const done = code === "resource_missing" || (await subscriptionEnded(id));
      if (!done) ok = false;
    }
  }
  return { ok, stopped, endsAt };
}

// ---- Manage Strive Elite (pro-manage.ts) ----------------------------------

function periodEndOf(sub: Stripe.Subscription): string | null {
  const end =
    (sub as unknown as { current_period_end?: number }).current_period_end ??
    sub.items?.data?.[0]?.current_period_end ??
    null;
  return end ? new Date(end * 1000).toISOString() : null;
}

// Where this account's card subscription stands, read from Stripe itself
// (our own row says "active" right up to the day a cancelled one ends).
// No running row, or Stripe not set up: "none". A Stripe that cannot be
// reached is an error, never "none", so a member is never told there is
// nothing to cancel when there is.
export async function proManageStatus(
  profileId: string
): Promise<{ ok: true; state: "on" | "ending" | "none"; date: string | null; trial?: boolean; monthCents?: number } | { ok: false }> {
  const ids = await runningSubscriptionIds(profileId);
  if (ids.length === 0) return { ok: true, state: "none", date: null };
  if (!isStripeConfigured()) return { ok: false };
  try {
    let ending: string | null = null;
    let endingSeen = false;
    let endingTrial = false;
    let endingCents: number | undefined;
    for (const id of ids) {
      const sub = await stripe().subscriptions.retrieve(id);
      if (sub.status !== "active" && sub.status !== "trialing" && sub.status !== "past_due") continue;
      const date = periodEndOf(sub);
      // one that still charges wins: that is the one to cancel
      // in the 3 free days (Dec 12 2026): nothing charged yet
      const trial = sub.status === "trialing";
      // the price THIS subscription was opened at ($29 before Dec 22 2026)
      const monthCents = subscriptionStatedCents(sub);
      if (!sub.cancel_at_period_end && !sub.cancel_at) {
        return { ok: true, state: "on", date, ...(trial ? { trial } : {}), ...(monthCents ? { monthCents } : {}) };
      }
      endingSeen = true;
      endingCents = monthCents ?? undefined;
      endingTrial = trial;
      ending = sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : date;
    }
    return endingSeen
      ? { ok: true, state: "ending", date: ending, ...(endingTrial ? { trial: true } : {}), ...(endingCents ? { monthCents: endingCents } : {}) }
      : { ok: true, state: "none", date: null };
  } catch {
    return { ok: false };
  }
}

// "Keep Strive Elite" after a cancel: the subscription charges again as
// before. Only one that is still running and set to stop.
export async function resumeSubscriptions(profileId: string): Promise<{ ok: boolean }> {
  const ids = await runningSubscriptionIds(profileId);
  if (ids.length === 0) return { ok: false };
  if (!isStripeConfigured()) return { ok: false };
  let resumed = 0;
  try {
    for (const id of ids) {
      const sub = await stripe().subscriptions.retrieve(id);
      if (sub.status !== "active" && sub.status !== "trialing" && sub.status !== "past_due") continue;
      if (!sub.cancel_at_period_end) continue;
      await stripe().subscriptions.update(id, { cancel_at_period_end: false });
      resumed++;
    }
  } catch {
    return { ok: false };
  }
  return { ok: resumed > 0 };
}
