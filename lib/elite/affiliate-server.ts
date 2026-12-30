// The affiliate program on the server (the rules are lib/elite/affiliate.ts).
// Every write is the service client's, and the database holds the lock
// (migration 099): an account's code is set once and never changed.
import { cookies } from "next/headers";
import { createServiceClient } from "./supabase/server";
import { isStripeConfigured, stripe } from "@/lib/stripe";
import {
  AFFILIATE_COOKIE,
  AFFILIATE_COUPON_ID,
  AFFILIATE_DISCOUNT_PERCENT,
  ATTACH_ERRORS,
  attachRefusal,
  affiliateView,
  cleanAffiliateCode,
  commissionFor,
  type AffiliateKind,
  type AffiliateVia,
  type AffiliateView,
  type AttachResult,
  type PaidInvoice,
} from "./affiliate";
import { PRO_CURRENCY, PRO_MONTHLY_CENTS, PRO_PLAN } from "./pro";
import { clubCouponId, clubCouponOff, clubPriceLine } from "./club-offer";
import { trackSignup } from "./firstpromoter";

import { orgOfAffiliateCode } from "./official-teams-db";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// The verified club whose partner code this is (103), or null: then the
// screens say the club's member perk, never "code". null before 103.
async function clubOfCode(admin: Admin, code: string): Promise<string | null> {
  return (await orgOfAffiliateCode(admin, code).catch(() => null))?.name ?? null;
}

export type AffiliateRow = {
  code: string;
  name: string;
  kind: AffiliateKind;
  email: string | null;
  profile_id: string | null;
  active: boolean;
  created_at: string;
};

export async function affiliateByCode(admin: Admin, code: string): Promise<AffiliateRow | null> {
  const { data, error } = await admin
    .from("elite_affiliates")
    .select("code, name, kind, email, profile_id, active, created_at")
    .eq("code", code)
    .maybeSingle();
  if (error) return null;
  return (data as AffiliateRow | null) ?? null;
}

// The code on the account. Before 099 is applied the column is not there:
// `ready` is false and the program stays dark (no box, no discount).
async function readAccountCode(admin: Admin, profileId: string): Promise<{ ready: boolean; code: string | null }> {
  const { data, error } = await admin.from("elite_profiles").select("affiliate_code").eq("id", profileId).maybeSingle();
  if (error) return { ready: false, code: null };
  return { ready: true, code: ((data as { affiliate_code: string | null } | null)?.affiliate_code as string | null) ?? null };
}
async function codeOnAccount(admin: Admin, profileId: string): Promise<string | null> {
  return (await readAccountCode(admin, profileId)).code;
}

// Has this account ever started a Strive Elite card subscription? A code is
// only taken before the first one (an earned month is not a payment).
export async function hasPaidPro(admin: Admin, profileId: string): Promise<boolean> {
  const { data } = await admin.from("elite_subscriptions").select("id").eq("profile_id", profileId).eq("plan", PRO_PLAN).limit(1);
  return Boolean(data?.length);
}

// The account's code as the screens show it, or null with none (or an
// affiliate a coach has since switched off: the discount already on a
// running subscription stays, but no new checkout carries it).
export async function affiliateFor(profileId: string): Promise<AffiliateView | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const code = await codeOnAccount(admin, profileId);
  if (!code) return null;
  const a = await affiliateByCode(admin, code);
  return a && a.active ? affiliateView(a, await clubOfCode(admin, a.code)) : null;
}

// What the screens beside the price need: the code's view, and whether to
// show the box that asks for one (no code on the account, never paid, the
// program switched on in the database).
export async function affiliateStatusFor(profileId: string): Promise<{ affiliate: AffiliateView | null; codeBox: boolean }> {
  const admin = createServiceClient();
  if (!admin) return { affiliate: null, codeBox: false };
  const acct = await readAccountCode(admin, profileId);
  if (!acct.ready) return { affiliate: null, codeBox: false };
  if (acct.code) {
    const a = await affiliateByCode(admin, acct.code);
    return { affiliate: a && a.active ? affiliateView(a, await clubOfCode(admin, a.code)) : null, codeBox: false };
  }
  return { affiliate: null, codeBox: !(await hasPaidPro(admin, profileId)) };
}

// The code a checkout for this account carries: the account's own, when
// its affiliate is still on. STRICT: a read that fails THROWS, so the
// checkout refuses to open instead of quietly charging $49 to an account
// the app just showed $44.10 (openProCheckout turns it into "try again").
export async function checkoutCodeFor(profileId: string): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin) throw new Error("no database");
  const { data, error } = await admin.from("elite_profiles").select("affiliate_code").eq("id", profileId).maybeSingle();
  if (error) throw new Error(error.message);
  const code = ((data as { affiliate_code: string | null } | null)?.affiliate_code as string | null) ?? null;
  if (!code) return null;
  const a = await admin.from("elite_affiliates").select("code, active").eq("code", code).maybeSingle();
  if (a.error) throw new Error(a.error.message);
  return (a.data as { active: boolean } | null)?.active ? code : null;
}

// Put a code on an account: the box beside Join, an affiliate's link at
// sign-up, or a coach by hand. One code per account, ever.
export async function attachAffiliate(
  profileId: string,
  raw: unknown,
  via: AffiliateVia,
  email?: string | null
): Promise<AttachResult> {
  const fail = (reason: keyof typeof ATTACH_ERRORS): AttachResult => ({ ok: false, reason, error: ATTACH_ERRORS[reason] });
  const admin = createServiceClient();
  if (!admin) return fail("failed");
  const code = cleanAffiliateCode(raw);
  const affiliate = code ? await affiliateByCode(admin, code) : null;
  const [current, hasPaid] = await Promise.all([codeOnAccount(admin, profileId), hasPaidPro(admin, profileId)]);
  const refusal = attachRefusal({
    affiliate: affiliate
      ? { code: affiliate.code, active: affiliate.active, profileId: affiliate.profile_id, email: affiliate.email }
      : null,
    profileId,
    email,
    current,
    hasPaid,
  });
  if (refusal === "same") return affiliate ? { ok: true, view: affiliateView(affiliate, await clubOfCode(admin, affiliate.code)) } : fail("failed");
  if (refusal) return fail(refusal);
  if (!affiliate) return fail("not_found");
  // only an account with no code takes one; the database refuses the rest
  const { data, error } = await admin
    .from("elite_profiles")
    .update({ affiliate_code: affiliate.code, affiliate_at: new Date().toISOString(), affiliate_via: via })
    .eq("id", profileId)
    .is("affiliate_code", null)
    .select("affiliate_code");
  if (error) return fail("failed");
  if (!data?.length) {
    // someone else's write got there first: read what the account carries
    const now = await codeOnAccount(admin, profileId);
    return now === affiliate.code ? { ok: true, view: affiliateView(affiliate, await clubOfCode(admin, affiliate.code)) } : fail(now ? "has_code" : "failed");
  }
  if (email) await trackSignup({ email, uid: profileId, code: affiliate.code }).catch(() => undefined);
  return { ok: true, view: affiliateView(affiliate, await clubOfCode(admin, affiliate.code)) };
}

// A website visit that came through an affiliate's link (/a/CODE sets the
// cookie): the code to put on the account being made.
export function affiliateFromCookie(): string | null {
  try {
    return cleanAffiliateCode(cookies().get(AFFILIATE_COOKIE)?.value);
  } catch {
    return null;
  }
}

// ---- Stripe ---------------------------------------------------------------

// A verified club's partner code (103): the checkout carries the club
// price's coupon (club-offer.ts), and its paid months earn the club's own
// amount. null for any other code; a read that fails is "not a club".
export async function isClubCode(code: string | null): Promise<boolean> {
  if (!code) return false;
  const admin = createServiceClient();
  if (!admin) return false;
  return Boolean(await clubOfCode(admin, code));
}

// The coupon a club's code carries: the list price down to the club price,
// forever, made the first time a checkout needs it (club-offer.ts).
const clubCouponsReady = new Set<string>();
export async function ensureClubCoupon(): Promise<string | null> {
  const id = clubCouponId(PRO_MONTHLY_CENTS);
  if (clubCouponsReady.has(id)) return id;
  if (!isStripeConfigured()) return null;
  const off = clubCouponOff(PRO_MONTHLY_CENTS);
  if (off <= 0) return null;
  const tryGet = async () => {
    await stripe().coupons.retrieve(id);
    clubCouponsReady.add(id);
    return id;
  };
  try {
    return await tryGet();
  } catch {
    try {
      await stripe().coupons.create({ id, amount_off: off, currency: PRO_CURRENCY, duration: "forever", name: `Club price: ${clubPriceLine()}` });
      clubCouponsReady.add(id);
      return id;
    } catch {
      try {
        return await tryGet();
      } catch {
        return null;
      }
    }
  }
}

let couponReady = false;
// The one 10% coupon, forever. Made the first time a checkout needs it.
export async function ensureAffiliateCoupon(): Promise<boolean> {
  if (couponReady) return true;
  if (!isStripeConfigured()) return false;
  try {
    await stripe().coupons.retrieve(AFFILIATE_COUPON_ID);
    couponReady = true;
    return true;
  } catch {
    try {
      await stripe().coupons.create({
        id: AFFILIATE_COUPON_ID,
        percent_off: AFFILIATE_DISCOUNT_PERCENT,
        duration: "forever",
        name: `Code: ${AFFILIATE_DISCOUNT_PERCENT}% off`,
      });
      couponReady = true;
      return true;
    } catch {
      // a second server made it at the same moment: it exists now
      try {
        await stripe().coupons.retrieve(AFFILIATE_COUPON_ID);
        couponReady = true;
        return true;
      } catch {
        return false;
      }
    }
  }
}

// The Stripe customer a checkout with a code is opened for. FirstPromoter's
// Stripe integration credits a sale to the affiliate when the Stripe
// CUSTOMER carries fp_uid (the uid we send it at sign-up: the account id)
// or the same email as the sign-up. Stripe makes no customer we can tag
// before a checkout, and a parent paying from /pro/for/<code> pays with
// their own email, so the customer is made (or found, or tagged) here,
// before the checkout opens. Never fails a checkout: with no customer the
// checkout opens on the email as before.
export async function affiliateCustomerFor(i: {
  profileId: string;
  email: string;
  code: string;
  customerId: string | null;
}): Promise<string | null> {
  if (!isStripeConfigured()) return i.customerId;
  const metadata = { fp_uid: i.profileId, profile_id: i.profileId, affiliate_code: i.code };
  try {
    if (i.customerId) {
      await stripe().customers.update(i.customerId, { metadata });
      return i.customerId;
    }
    // a customer made for this account by an earlier checkout that was
    // never paid (search can lag a minute; the idempotency key covers that)
    const found = await stripe()
      .customers.search({ query: `metadata['fp_uid']:'${i.profileId}'`, limit: 1 })
      .catch(() => null);
    const existing = found?.data?.[0]?.id;
    if (existing) return existing;
    const made = await stripe().customers.create(
      { email: i.email, metadata },
      { idempotencyKey: `strive-affiliate-customer-${i.profileId}-${i.email.trim().toLowerCase()}` }
    );
    return made.id;
  } catch {
    return i.customerId;
  }
}

// A subscription paid in a checkout opened BEFORE the account's code went
// on (an old Safari tab, a parent's earlier link): the app now shows the
// price with the code, so the subscription is given the same 10% coupon
// and the code from its next month, and its customer the fp_uid tag.
// Nothing changes on a subscription that already carries the code. Called
// every time a Pro checkout is switched on (idempotent); never fails one.
export async function matchSubscriptionToCode(i: {
  profileId: string;
  subscriptionId: string | null;
  customerId: string | null;
  checkoutCode: string | null;
}): Promise<"matched" | "already" | "none" | "failed"> {
  if (!i.subscriptionId || !isStripeConfigured()) return "none";
  let code: string | null;
  try {
    code = await checkoutCodeFor(i.profileId);
  } catch {
    return "failed";
  }
  if (!code) return "none";
  if (i.checkoutCode === code) return "already";
  const club = await isClubCode(code);
  const coupon = club ? await ensureClubCoupon() : (await ensureAffiliateCoupon()) ? AFFILIATE_COUPON_ID : null;
  if (!coupon) return "failed";
  try {
    const sub = await stripe().subscriptions.retrieve(i.subscriptionId);
    const meta = (sub.metadata ?? {}) as Record<string, string>;
    if (meta.affiliate_code === code) return "already";
    await stripe().subscriptions.update(i.subscriptionId, {
      discounts: [{ coupon }],
      metadata: { ...meta, affiliate_code: code, fp_uid: i.profileId, ...(club ? { club: "1" } : {}) },
    });
    if (i.customerId) {
      await stripe()
        .customers.update(i.customerId, { metadata: { fp_uid: i.profileId, profile_id: i.profileId, affiliate_code: code } })
        .catch(() => undefined);
    }
    return "matched";
  } catch {
    return "failed";
  }
}

// A paid Strive Elite invoice (the webhook, invoice.paid). An account with a
// code gets one row per invoice, with $7.25 for a month the player paid
// and $0 for a month that cost them nothing (the 5-friends credit).
export async function recordAffiliatePayment(inv: PaidInvoice): Promise<"recorded" | "skipped" | "failed"> {
  if (inv.plan !== PRO_PLAN || !inv.profileId || !/^[0-9a-f-]{36}$/i.test(inv.profileId)) return "skipped";
  // only a month the subscription was charged WITH the code earns a
  // commission: a $29 month paid before the code was matched earns nothing
  const code = inv.code;
  if (!code) return "skipped";
  const admin = createServiceClient();
  if (!admin) return "failed";
  const { error } = await admin.from("elite_affiliate_payments").upsert(
    {
      invoice_id: inv.id,
      profile_id: inv.profileId,
      code,
      amount_cents: Math.max(0, Math.round(inv.amountPaid)),
      commission_cents: commissionFor(inv.amountPaid, inv.club === true || (await isClubCode(code))),
      paid_at: new Date((inv.paidAt ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    },
    { onConflict: "invoice_id", ignoreDuplicates: true }
  );
  return error ? "failed" : "recorded";
}

// The affiliate behind a code, when it is switched on (the landing page).
export async function affiliateLive(code: string): Promise<{ code: string; name: string } | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const a = await affiliateByCode(admin, code);
  return a && a.active ? { code: a.code, name: a.name } : null;
}
