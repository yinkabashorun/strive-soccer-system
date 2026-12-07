// FIRSTPROMOTER, BEHIND ONE SWITCH (Coach Yinka, Dec 1 2026: "leave the
// FirstPromoter calls behind a clean switch to wire in when I have the
// account and key").
//
// OFF until BOTH are set in Vercel:
//   FIRSTPROMOTER_API_KEY      the account's API key (through the secure
//                              form, never in chat or this repo)
//   FIRSTPROMOTER_ACCOUNT_ID   the account's id (not a secret)
//
// Off, every call here does nothing and says so; the program still runs
// in full on our side: the code on the account, the 10% coupon at
// checkout, and every paid month with its $7.25 in
// elite_affiliate_payments and on /coach/affiliates.
//
// On, the one thing FirstPromoter is told from here is who joined with
// which code (a "signup", uid = the account id, ref_id = the code). The
// payments it pays commission on come from its own Stripe integration,
// which credits a sale when the Stripe CUSTOMER carries fp_uid = that same
// uid, or the same email (lib/elite/affiliate-server.ts
// affiliateCustomerFor tags the customer before every checkout with a
// code). The campaign's reward is set in FirstPromoter as a FIXED $7.25
// per payment, every month (a percentage there would be read off the
// discounted price).
//
// CHECKED Dec 1 2026 against FirstPromoter's v2 docs ("Tracking leads and
// sign-ups", read through search; docs.firstpromoter.com is blocked from
// the build session): POST https://api.firstpromoter.com/api/v2/track/signup,
// "Authorization: Bearer <key>" and "Account-ID: <id>", a JSON body of
// email, uid, ref_id. The key is a v2 key (Settings, Integrations, Manage
// API Keys), not the legacy one (v1 reads X-API-KEY).
export const FIRSTPROMOTER_BASE = "https://api.firstpromoter.com/api/v2";

export function firstPromoterOn(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.FIRSTPROMOTER_API_KEY?.trim() && env.FIRSTPROMOTER_ACCOUNT_ID?.trim());
}

export type FpResult = { sent: true } | { sent: false; reason: "off" | "failed" };

// The request FirstPromoter's "track signup" takes. Pure, so the shape is
// held by a test.
export function signupRequest(
  i: { email: string; uid: string; code: string },
  env: Record<string, string | undefined> = process.env
): { url: string; init: RequestInit } | null {
  if (!firstPromoterOn(env)) return null;
  return {
    url: `${FIRSTPROMOTER_BASE}/track/signup`,
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.FIRSTPROMOTER_API_KEY!.trim()}`,
        "Account-ID": env.FIRSTPROMOTER_ACCOUNT_ID!.trim(),
        "Content-Type": "application/json",
      },
      // ref_id is the affiliate's code: each affiliate's ref id in
      // FirstPromoter is set to the same code they share
      body: JSON.stringify({ email: i.email, uid: i.uid, ref_id: i.code }),
    },
  };
}

// Tell FirstPromoter an account joined with a code. Best effort: it never
// holds up a sign-up or a checkout, and our own record is already written.
export async function trackSignup(i: { email: string; uid: string; code: string }): Promise<FpResult> {
  const req = signupRequest(i);
  if (!req) return { sent: false, reason: "off" };
  try {
    const res = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(5000) });
    if (res.ok) return { sent: true };
    // in the server log (Vercel), never the key: the first real sign-up
    // with a code is the live check of the key, the account id and the path
    const why = (await res.text().catch(() => "")).slice(0, 200);
    console.warn(`[firstpromoter] track/signup ${res.status} for code ${i.code}: ${why}`);
    return { sent: false, reason: "failed" };
  } catch (e) {
    console.warn(`[firstpromoter] track/signup did not reach FirstPromoter: ${(e as Error)?.message ?? e}`);
    return { sent: false, reason: "failed" };
  }
}

// A NEW PARTNER IS ADDED IN FIRSTPROMOTER BY ITSELF (Coach Yinka, Dec 3
// 2026: "Yes duh", to adding a partner there the moment they make a code,
// so FirstPromoter emails them its own invite to set up how they get paid).
//
// CHECKED Dec 3 2026 against FirstPromoter's v2 docs (docs.firstpromoter.com,
// read directly):
//   1. POST {base}/company/promoters, body email (required), cust_id,
//      profile { first_name, last_name }, drip_emails (true = FirstPromoter
//      sends its welcome email), always_approve (default true). The
//      response (201) carries promoter_campaigns[] with each one's id and
//      the ref_token FirstPromoter made up.
//   2. PUT {base}/company/promoter_campaigns/{id}, body { ref_token }: the
//      partner's referral id becomes OUR code, so track/signup's ref_id
//      (the code) lands on them.
export function nameParts(name: string): { first_name: string; last_name?: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words.shift() ?? "";
  return words.length ? { first_name: first, last_name: words.join(" ") } : { first_name: first };
}

function fpHeaders(env: Record<string, string | undefined>): Record<string, string> {
  return {
    Authorization: `Bearer ${env.FIRSTPROMOTER_API_KEY!.trim()}`,
    "Account-ID": env.FIRSTPROMOTER_ACCOUNT_ID!.trim(),
    "Content-Type": "application/json",
  };
}

export function createPromoterRequest(
  i: { email: string; name: string; code: string },
  env: Record<string, string | undefined> = process.env
): { url: string; init: RequestInit } | null {
  if (!firstPromoterOn(env)) return null;
  return {
    url: `${FIRSTPROMOTER_BASE}/company/promoters`,
    init: {
      method: "POST",
      headers: fpHeaders(env),
      body: JSON.stringify({ email: i.email, cust_id: i.code, profile: nameParts(i.name), drip_emails: true }),
    },
  };
}

export function refTokenRequest(
  promoterCampaignId: number,
  code: string,
  env: Record<string, string | undefined> = process.env
): { url: string; init: RequestInit } | null {
  if (!firstPromoterOn(env)) return null;
  return {
    url: `${FIRSTPROMOTER_BASE}/company/promoter_campaigns/${promoterCampaignId}`,
    init: { method: "PUT", headers: fpHeaders(env), body: JSON.stringify({ ref_token: code }) },
  };
}

// "added": in FirstPromoter, invited, and their referral id is the code.
// "added_no_code": in FirstPromoter and invited, but the referral id could
// not be set to the code (a coach sets it there by hand).
export type AddPromoterResult = { done: "added" | "added_no_code" } | { done: "off" | "failed" | "exists" };

// FirstPromoter refuses a second promoter on the same email; that partner is
// already in, so it is not a failure.
export function alreadyThere(status: number, body: string): boolean {
  return (status === 400 || status === 422) && /taken|already/i.test(body);
}

export async function addPromoter(i: { email: string; name: string; code: string }): Promise<AddPromoterResult> {
  const req = createPromoterRequest(i);
  if (!req) return { done: "off" };
  try {
    const res = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      const why = (await res.text().catch(() => "")).slice(0, 200);
      if (alreadyThere(res.status, why)) return { done: "exists" };
      console.warn(`[firstpromoter] create promoter ${res.status} for code ${i.code}: ${why}`);
      return { done: "failed" };
    }
    const body = (await res.json().catch(() => null)) as { promoter_campaigns?: { id?: number }[] } | null;
    const pcId = body?.promoter_campaigns?.[0]?.id;
    const put = typeof pcId === "number" ? refTokenRequest(pcId, i.code) : null;
    if (!put) {
      console.warn(`[firstpromoter] promoter for code ${i.code} has no campaign to set the code on`);
      return { done: "added_no_code" };
    }
    const r2 = await fetch(put.url, { ...put.init, signal: AbortSignal.timeout(8000) });
    if (!r2.ok) {
      const why = (await r2.text().catch(() => "")).slice(0, 200);
      console.warn(`[firstpromoter] set ref_token ${r2.status} for code ${i.code}: ${why}`);
      return { done: "added_no_code" };
    }
    return { done: "added" };
  } catch (e) {
    console.warn(`[firstpromoter] create promoter did not reach FirstPromoter: ${(e as Error)?.message ?? e}`);
    return { done: "failed" };
  }
}

// The one line the coaches are texted about a new partner.
export function newPartnerText(p: { name: string; code: string; email: string }, done: AddPromoterResult["done"]): string {
  const head = `New partner: ${p.name}, code ${p.code}, ${p.email}.`;
  const tail = "Switch it off at /coach/affiliates if it looks wrong.";
  if (done === "added") return `${head} Added to FirstPromoter, which emails them to set up how they get paid. ${tail}`;
  if (done === "exists") return `${head} Already in FirstPromoter. ${tail}`;
  if (done === "added_no_code")
    return `${head} Added to FirstPromoter and invited, but set their referral id to ${p.code} there by hand. ${tail}`;
  return `${head} Add them in FirstPromoter so they get paid. ${tail}`;
}
